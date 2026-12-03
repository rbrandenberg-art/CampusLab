# Clústeres RabbitMQ (2 nodos) y Kafka (3 ZooKeeper + 3 brokers)

## Qué cambió

| | Antes | Ahora |
|---|---|---|
| RabbitMQ | 1 nodo (`campuslab-rabbitmq`) | 2 nodos `campuslab-rabbitmq-1/2` + policy `ha-cmd` (mirroring de `q.cmd.*`) |
| Kafka | 1 ZooKeeper + 1 broker | 3 ZooKeeper (`campuslab-zookeeper-1..3`) + 3 brokers (`campuslab-kafka-1..3`) |
| Tópicos | creados a mano, 1 partición, réplica 1 | creados por `ms-campuslab-kafka`: 3 particiones, réplica 3, `min.insync.replicas=2` |
| Apps | `RABBITMQ_HOST` / 1 bootstrap | `SPRING_RABBITMQ_ADDRESSES` (2 nodos) / 3 bootstrap servers |

Archivos: `infra/mq/docker-compose.yml`, `infra/mq/cluster.conf`, `infra/kafka/docker-compose.yml`, `infra/apps/docker-compose.yml`.

## Desplegar en AWS

### 0. Security groups
Desde la EC2 **backapps** tienen que estar abiertos:
- EC2 **mq** (10.0.12.254): `5672`, **`5673`** (nuevo), y para la UI `15672`, **`15673`** (nuevo).
- EC2 **kafka** (10.0.12.147): `9092`, **`9093`**, **`9094`** (nuevos). UI en `8090`.

### 1. EC2 mq
```bash
cd CampusLab && git pull
cd infra/mq
docker compose down --remove-orphans      # borra el contenedor viejo de 1 nodo
docker compose up -d
docker logs campuslab-rabbitmq-init       # debe listar los 2 nodos en "Running Nodes"
```

### 2. EC2 kafka
```bash
cd CampusLab && git pull
cd infra/kafka
docker compose down --remove-orphans      # borra broker/zookeeper viejos
docker volume rm campuslab-kafka-data     # datos del broker viejo (tópicos con réplica 1)
docker compose up -d
docker exec campuslab-kafka-1 bash -c "zookeeper-shell campuslab-zookeeper-1:2181 ls /brokers/ids"   # -> [1, 2, 3]
```
> 6 JVMs: si la instancia tiene poca RAM, activar el swap (comando en `Instrucciones.txt`).
> Cada broker usa máx. 512 MB de heap y cada ZooKeeper 256 MB.

### 3. EC2 backapps
```bash
cd CampusLab && git pull
cd infra/apps
docker compose up -d --force-recreate     # toma las nuevas variables de entorno
docker logs campuslab-kafka-admin | grep -i topic
```

## Comandos para la demo del video

**RabbitMQ (puntos 9–12)**
```bash
docker exec campuslab-rabbitmq-1 rabbitmqctl cluster_status          # 2 nodos running
docker exec campuslab-rabbitmq-1 rabbitmqctl list_queues name policy consumers slave_pids
docker exec campuslab-rabbitmq-1 rabbitmqctl list_bindings source_name routing_key destination_name
```
Resiliencia: `docker stop campuslab-rabbitmq-1` → las colas siguen en el nodo 2 (UI en `:15673`), las apps se reconectan. `docker start campuslab-rabbitmq-1` para volver.

**Kafka (puntos 14–18)**
```bash
docker exec campuslab-kafka-1 kafka-topics --bootstrap-server campuslab-kafka-1:9092 --describe --topic bookings.events
#   Leader / Replicas / Isr por partición -> replicación 3
docker exec campuslab-kafka-1 kafka-consumer-groups --bootstrap-server campuslab-kafka-1:9092 --describe --all-groups
#   CURRENT-OFFSET / LOG-END-OFFSET / LAG por partición y consumer group
```
Resiliencia: `docker stop campuslab-kafka-2` → `--describe` muestra que cambian los líderes y el ISR baja a 2; con `min.insync.replicas=2` se sigue publicando. `docker start campuslab-kafka-2` y el ISR vuelve a 3.

Kafka UI: `http://<ip-kafka>:8090` → Brokers (3), Topics (particiones/réplicas), Consumers (lag).

## Local (Docker Desktop)
```bash
cd infra/kafka && KAFKA_HOST_IP=localhost docker compose up -d
cd infra/mq && docker compose up -d
cd infra/apps && docker compose -f docker-compose.yml -f ../local/apps.local.yml up -d
```
