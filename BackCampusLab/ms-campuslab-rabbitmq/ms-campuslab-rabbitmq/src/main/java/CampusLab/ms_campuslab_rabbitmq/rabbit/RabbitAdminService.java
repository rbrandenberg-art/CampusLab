package CampusLab.ms_campuslab_rabbitmq.rabbit;

import java.util.Set;

import org.springframework.amqp.core.AmqpAdmin;
import org.springframework.amqp.core.Binding;
import org.springframework.amqp.core.Exchange;
import org.springframework.amqp.core.ExchangeBuilder;
import org.springframework.amqp.core.Queue;
import org.springframework.amqp.core.QueueBuilder;
import org.springframework.stereotype.Service;

@Service
public class RabbitAdminService {

    /**
     * Topología de la que depende el flujo de reservas: no se puede borrar desde
     * la API de administración (sí se puede crear topología nueva y borrarla).
     */
    private static final Set<String> PROTECTED_EXCHANGES = Set.of(
            RabbitTopologyConstants.EXCHANGE_CMD_DIRECT,
            RabbitTopologyConstants.EXCHANGE_CMD_TOPIC,
            RabbitTopologyConstants.EXCHANGE_CMD_DEAD_DLX);

    private static final Set<String> PROTECTED_QUEUES = Set.of(
            RabbitTopologyConstants.QUEUE_EMAIL,
            RabbitTopologyConstants.QUEUE_PREP,
            RabbitTopologyConstants.QUEUE_VOUCHER,
            RabbitTopologyConstants.QUEUE_EMAIL_DLQ,
            RabbitTopologyConstants.QUEUE_PREP_DLQ,
            RabbitTopologyConstants.QUEUE_VOUCHER_DLQ);

    private final AmqpAdmin amqpAdmin;

    // Spring inyecta automáticamente AmqpAdmin, que es la herramienta oficial para modificar RabbitMQ
    public RabbitAdminService(AmqpAdmin amqpAdmin) {
        this.amqpAdmin = amqpAdmin;
    }

    public void createQueue(String queueName, boolean durable) {
        Queue queue = durable ? QueueBuilder.durable(queueName).build() : QueueBuilder.nonDurable(queueName).build();
        amqpAdmin.declareQueue(queue);
    }

    public boolean deleteQueue(String queueName) {
        if (PROTECTED_QUEUES.contains(queueName)) {
            throw new ProtectedTopologyException("La cola '" + queueName + "' es parte de la topología del sistema");
        }
        // Elimina la cola. Devuelve true si existía y se eliminó.
        return amqpAdmin.deleteQueue(queueName);
    }

    /** Declara un exchange (direct, topic o fanout). Es idempotente si ya existe igual. */
    public void createExchange(String name, String type, boolean durable) {
        Exchange exchange = new ExchangeBuilder(name, type).durable(durable).build();
        amqpAdmin.declareExchange(exchange);
    }

    public boolean deleteExchange(String name) {
        if (PROTECTED_EXCHANGES.contains(name)) {
            throw new ProtectedTopologyException("El exchange '" + name + "' es parte de la topología del sistema");
        }
        return amqpAdmin.deleteExchange(name);
    }

    /** Une una cola a un exchange con una routing key (o patrón, si el exchange es topic). */
    public void createBinding(String exchange, String queue, String routingKey) {
        amqpAdmin.declareBinding(
                new Binding(queue, Binding.DestinationType.QUEUE, exchange, routingKey, null));
    }

    public static class ProtectedTopologyException extends RuntimeException {
        public ProtectedTopologyException(String message) {
            super(message);
        }
    }
}
