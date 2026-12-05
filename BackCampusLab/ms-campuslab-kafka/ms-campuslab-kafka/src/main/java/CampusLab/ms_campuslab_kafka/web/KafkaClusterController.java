package CampusLab.ms_campuslab_kafka.web;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.apache.kafka.clients.admin.AdminClient;
import org.apache.kafka.clients.admin.AlterConfigOp;
import org.apache.kafka.clients.admin.Config;
import org.apache.kafka.clients.admin.ConfigEntry;
import org.apache.kafka.clients.admin.ConsumerGroupDescription;
import org.apache.kafka.clients.admin.ConsumerGroupListing;
import org.apache.kafka.clients.admin.DescribeClusterResult;
import org.apache.kafka.clients.admin.ListOffsetsResult.ListOffsetsResultInfo;
import org.apache.kafka.clients.admin.NewPartitions;
import org.apache.kafka.clients.admin.NewTopic;
import org.apache.kafka.clients.admin.OffsetSpec;
import org.apache.kafka.clients.admin.TopicDescription;
import org.apache.kafka.clients.consumer.OffsetAndMetadata;
import org.apache.kafka.common.Node;
import org.apache.kafka.common.TopicPartition;
import org.apache.kafka.common.config.ConfigResource;
import org.apache.kafka.common.errors.TopicExistsException;
import org.apache.kafka.common.errors.UnknownTopicOrPartitionException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.kafka.core.KafkaAdmin;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Administración del clúster Kafka EN VIVO (a diferencia de /topics, que muestra
 * lo declarado). Usa el AdminClient de Kafka con la misma configuración que KafkaAdmin.
 *
 *   GET    /api/admin/kafka/cluster                 brokers y controlador
 *   GET    /api/admin/kafka/topics/{name}/partitions líder, réplicas e ISR por partición
 *   GET    /api/admin/kafka/consumer-groups         offset confirmado, log-end-offset y lag
 *   POST   /api/admin/kafka/topics                  crear tópico
 *   GET    /api/admin/kafka/topics/{name}/config     configuración propia del tópico
 *   PUT    /api/admin/kafka/topics/{name}/config     modificar configuración (p. ej. retention.ms)
 *   PUT    /api/admin/kafka/topics/{name}/partitions aumentar el número de particiones
 *   DELETE /api/admin/kafka/topics/{name}           borrar tópico (no los del sistema)
 *
 * Los tópicos del sistema no se pueden borrar ni modificar desde la API (409).
 *
 * Protegido para rol ADMIN (ver config.SecurityConfig).
 */
@RestController
@RequestMapping("/api/admin/kafka")
public class KafkaClusterController {

    private static final long TIMEOUT_SECONDS = 10;

    /** Tópicos de los que depende CampusLab: no se pueden borrar desde la API. */
    private static final Set<String> PROTECTED_TOPICS =
            Set.of("bookings.events", "audit.timeline", "bookings.events.DLT", "audit.timeline.DLT");

    private final KafkaAdmin kafkaAdmin;

    public KafkaClusterController(KafkaAdmin kafkaAdmin) {
        this.kafkaAdmin = kafkaAdmin;
    }

    // ---------- Respuestas ----------

    public record BrokerView(int id, String host, int port, boolean controller) {}

    public record ClusterView(String clusterId, int brokerCount, List<BrokerView> brokers) {}

    public record PartitionView(int partition, int leader, List<Integer> replicas, List<Integer> isr,
            boolean underReplicated) {}

    public record TopicPartitionsView(String topic, int partitions, int replicationFactor,
            List<PartitionView> details) {}

    public record PartitionLagView(String topic, int partition, long currentOffset, long logEndOffset, long lag) {}

    public record ConsumerGroupView(String groupId, String state, int members, long totalLag,
            List<PartitionLagView> partitions) {}

    public record CreateTopicRequest(String name, int partitions, short replicationFactor) {}

    /** Configuraciones a cambiar, p. ej. {"retention.ms": "86400000"}. */
    public record UpdateConfigRequest(Map<String, String> configs) {}

    /** Nuevo total de particiones. Kafka solo permite aumentarlas, nunca reducirlas. */
    public record UpdatePartitionsRequest(int partitions) {}

    public record TopicConfigView(String topic, Map<String, String> configs) {}

    // ---------- Endpoints ----------

    @GetMapping("/cluster")
    public ClusterView cluster() throws Exception {
        try (AdminClient admin = adminClient()) {
            DescribeClusterResult result = admin.describeCluster();
            Node controller = await(result.controller());
            List<BrokerView> brokers = await(result.nodes()).stream()
                    .sorted(Comparator.comparingInt(Node::id))
                    .map(n -> new BrokerView(n.id(), n.host(), n.port(), n.id() == controller.id()))
                    .toList();
            return new ClusterView(await(result.clusterId()), brokers.size(), brokers);
        }
    }

    @GetMapping("/topics/{name}/partitions")
    public TopicPartitionsView partitions(@PathVariable String name) throws Exception {
        try (AdminClient admin = adminClient()) {
            TopicDescription description = await(admin.describeTopics(List.of(name)).allTopicNames()).get(name);
            List<PartitionView> details = description.partitions().stream()
                    .map(p -> new PartitionView(
                            p.partition(),
                            p.leader() == null ? -1 : p.leader().id(),
                            p.replicas().stream().map(Node::id).toList(),
                            p.isr().stream().map(Node::id).toList(),
                            p.isr().size() < p.replicas().size()))
                    .toList();
            int rf = description.partitions().isEmpty() ? 0 : description.partitions().get(0).replicas().size();
            return new TopicPartitionsView(name, details.size(), rf, details);
        }
    }

    /**
     * Lag = log-end-offset (último offset escrito en la partición) - offset confirmado
     * por el consumer group. Lag 0 = el grupo está al día.
     */
    @GetMapping("/consumer-groups")
    public List<ConsumerGroupView> consumerGroups() throws Exception {
        try (AdminClient admin = adminClient()) {
            List<String> groupIds = await(admin.listConsumerGroups().all()).stream()
                    .map(ConsumerGroupListing::groupId)
                    .sorted()
                    .toList();
            Map<String, ConsumerGroupDescription> descriptions =
                    await(admin.describeConsumerGroups(groupIds).all());

            List<ConsumerGroupView> result = new ArrayList<>();
            for (String groupId : groupIds) {
                Map<TopicPartition, OffsetAndMetadata> committed =
                        await(admin.listConsumerGroupOffsets(groupId).partitionsToOffsetAndMetadata());
                Map<TopicPartition, ListOffsetsResultInfo> latest = committed.isEmpty() ? Map.of()
                        : await(admin.listOffsets(committed.keySet().stream()
                                .collect(Collectors.toMap(Function.identity(), tp -> OffsetSpec.latest())))
                                .all());

                List<PartitionLagView> partitions = committed.entrySet().stream()
                        .filter(e -> e.getValue() != null)
                        .map(e -> {
                            long current = e.getValue().offset();
                            long end = latest.get(e.getKey()).offset();
                            return new PartitionLagView(e.getKey().topic(), e.getKey().partition(),
                                    current, end, Math.max(0, end - current));
                        })
                        .sorted(Comparator.comparing(PartitionLagView::topic)
                                .thenComparingInt(PartitionLagView::partition))
                        .toList();

                ConsumerGroupDescription description = descriptions.get(groupId);
                result.add(new ConsumerGroupView(
                        groupId,
                        description == null ? "UNKNOWN" : String.valueOf(description.groupState()),
                        description == null ? 0 : description.members().size(),
                        partitions.stream().mapToLong(PartitionLagView::lag).sum(),
                        partitions));
            }
            return result;
        }
    }

    @PostMapping("/topics")
    public ResponseEntity<String> createTopic(@RequestBody CreateTopicRequest request) throws Exception {
        if (request.name() == null || !request.name().matches("^[a-zA-Z0-9._-]+$")) {
            return ResponseEntity.badRequest().body("Nombre inválido: solo letras, números, puntos y guiones.");
        }
        if (request.partitions() < 1 || request.partitions() > 50) {
            return ResponseEntity.badRequest().body("partitions debe estar entre 1 y 50.");
        }
        if (request.replicationFactor() < 1 || request.replicationFactor() > 3) {
            return ResponseEntity.badRequest().body("replicationFactor debe estar entre 1 y 3 (hay 3 brokers).");
        }
        try (AdminClient admin = adminClient()) {
            await(admin.createTopics(List.of(
                    new NewTopic(request.name(), request.partitions(), request.replicationFactor()))).all());
            return ResponseEntity.status(HttpStatus.CREATED).body("Tópico '" + request.name() + "' creado con "
                    + request.partitions() + " particiones y réplica " + request.replicationFactor() + ".");
        }
    }

    @GetMapping("/topics/{name}/config")
    public TopicConfigView topicConfig(@PathVariable String name) throws Exception {
        ConfigResource resource = new ConfigResource(ConfigResource.Type.TOPIC, name);
        try (AdminClient admin = adminClient()) {
            Config config = await(admin.describeConfigs(List.of(resource)).all()).get(resource);
            Map<String, String> custom = config.entries().stream()
                    .filter(e -> e.source() == ConfigEntry.ConfigSource.DYNAMIC_TOPIC_CONFIG)
                    .collect(Collectors.toMap(ConfigEntry::name, ConfigEntry::value, (a, b) -> a,
                            java.util.TreeMap::new));
            return new TopicConfigView(name, custom);
        }
    }

    @PutMapping("/topics/{name}/config")
    public ResponseEntity<String> updateTopicConfig(@PathVariable String name,
            @RequestBody UpdateConfigRequest request) throws Exception {
        if (PROTECTED_TOPICS.contains(name)) {
            return protectedTopic(name);
        }
        if (request.configs() == null || request.configs().isEmpty()) {
            return ResponseEntity.badRequest().body("Indica al menos una configuración en 'configs'.");
        }
        ConfigResource resource = new ConfigResource(ConfigResource.Type.TOPIC, name);
        List<AlterConfigOp> ops = request.configs().entrySet().stream()
                .map(e -> new AlterConfigOp(new ConfigEntry(e.getKey(), e.getValue()), AlterConfigOp.OpType.SET))
                .toList();
        try (AdminClient admin = adminClient()) {
            await(admin.incrementalAlterConfigs(Map.of(resource, ops)).all());
            return ResponseEntity.ok("Tópico '" + name + "' actualizado: " + request.configs() + ".");
        }
    }

    @PutMapping("/topics/{name}/partitions")
    public ResponseEntity<String> updatePartitions(@PathVariable String name,
            @RequestBody UpdatePartitionsRequest request) throws Exception {
        if (PROTECTED_TOPICS.contains(name)) {
            return protectedTopic(name);
        }
        if (request.partitions() < 1 || request.partitions() > 50) {
            return ResponseEntity.badRequest().body("partitions debe estar entre 1 y 50.");
        }
        try (AdminClient admin = adminClient()) {
            await(admin.createPartitions(Map.of(name, NewPartitions.increaseTo(request.partitions()))).all());
            return ResponseEntity.ok("Tópico '" + name + "' ahora tiene " + request.partitions() + " particiones.");
        }
    }

    @DeleteMapping("/topics/{name}")
    public ResponseEntity<String> deleteTopic(@PathVariable String name) throws Exception {
        if (PROTECTED_TOPICS.contains(name)) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body("El tópico '" + name + "' es parte de la topología del sistema y no se puede eliminar.");
        }
        try (AdminClient admin = adminClient()) {
            await(admin.deleteTopics(List.of(name)).all());
            return ResponseEntity.ok("Tópico '" + name + "' eliminado.");
        }
    }

    // ---------- Errores ----------

    @ExceptionHandler(ExecutionException.class)
    public ResponseEntity<String> onKafkaError(ExecutionException ex) {
        Throwable cause = ex.getCause();
        if (cause instanceof UnknownTopicOrPartitionException) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body("El tópico no existe.");
        }
        if (cause instanceof TopicExistsException) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body("El tópico ya existe.");
        }
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .body("Kafka rechazó la operación: " + (cause != null ? cause.getMessage() : ex.getMessage()));
    }

    @ExceptionHandler(TimeoutException.class)
    public ResponseEntity<String> onTimeout(TimeoutException ex) {
        return ResponseEntity.status(HttpStatus.GATEWAY_TIMEOUT).body("Kafka no respondió a tiempo.");
    }

    // ---------- Helpers ----------

    private static ResponseEntity<String> protectedTopic(String name) {
        return ResponseEntity.status(HttpStatus.CONFLICT)
                .body("El tópico '" + name + "' es parte de la topología del sistema y no se puede modificar.");
    }

    private AdminClient adminClient() {
        return AdminClient.create(kafkaAdmin.getConfigurationProperties());
    }

    private static <T> T await(org.apache.kafka.common.KafkaFuture<T> future)
            throws ExecutionException, InterruptedException, TimeoutException {
        return future.get(TIMEOUT_SECONDS, TimeUnit.SECONDS);
    }
}
