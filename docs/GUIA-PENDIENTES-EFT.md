# Guía paso a paso — pendientes para la defensa EFT

Entrega: **sábado 5 de diciembre de 2026, 23:59**. Orden sugerido: **Parte A** (AWS, hoy, porque depende de rhudy y de las EC2) → **Parte B** (código) → **Parte C** (grabar).

Cada paso dice qué punto de la pauta cubre (P1…P21).

---

## Parte A — AWS y Azure

### A1. Juntar la rama con `main`
1. Abrir https://github.com/rbrandenberg-art/CampusLab/pull/new/feat/clusters-y-rediseno-front
2. **Create pull request** → revisar → **Merge pull request**.

### A2. Security groups (consola EC2 → Security Groups)
Regla de entrada desde el security group (o la IP privada) de **backapps**:

| EC2 | Puertos nuevos | Para qué |
|---|---|---|
| mq (10.0.12.254) | `5673` | AMQP del nodo 2 |
| mq | `15673` | UI del nodo 2 (desde tu IP, para la demo) |
| kafka (10.0.12.147) | `9093`, `9094` | brokers 2 y 3 |
| kafka | `8090` | Kafka UI (desde tu IP, para la demo) |

### A3. EC2 mq — clúster RabbitMQ (P9)
```bash
cd CampusLab && git checkout main && git pull
cd infra/mq
docker compose down --remove-orphans
docker compose up -d
docker logs campuslab-rabbitmq-init      # "Running Nodes": rabbitmq-1 y rabbitmq-2
```

### A4. EC2 kafka — clúster Kafka (P14, P15)
```bash
cd CampusLab && git checkout main && git pull
cd infra/kafka
docker compose down --remove-orphans
docker volume rm campuslab-kafka-data    # tópicos viejos con réplica 1
docker compose up -d
docker exec campuslab-kafka-1 bash -c "zookeeper-shell campuslab-zookeeper-1:2181 ls /brokers/ids"   # [1, 2, 3]
```
Si la máquina queda corta de RAM: comando de swap en `Instrucciones.txt`.

### A5. EC2 backapps — microservicios (P8, P16)
```bash
cd CampusLab && git checkout main && git pull
cd infra/apps
docker compose up -d --build --force-recreate
docker ps                                 # los 8 en "Up"
docker exec campuslab-kafka-admin true && docker logs campuslab-kafka-admin | grep -i topic
```
Verificar en la EC2 kafka que los tópicos quedaron bien:
```bash
docker exec campuslab-kafka-1 kafka-topics --bootstrap-server campuslab-kafka-1:9092 --describe | grep "^Topic"
# PartitionCount: 3  ReplicationFactor: 3
```

### A6. EC2 front — nuevo diseño (P3, P8)
```bash
cd CampusLab && git checkout main && git pull
cd CampuLab
docker build -t campuslab-front .
docker rm -f campuslab-front
docker run -d --name campuslab-front -p 80:80 campuslab-front
```
Desde tu PC: túnel SSH (`Inicio.txt`) → http://localhost:5173

### A7. API Gateway — revisar el authorizer JWT (P4)
Consola → **API Gateway** → tu API (`1ys8og4lx9`):
1. **Authorization** → debe haber un authorizer tipo **JWT**:
   - *Issuer*: el `iss` de tus tokens. Los de esta app son v1: `https://sts.windows.net/<TENANT_ID>/`
   - *Audience*: `api://12b62be7-f3e9-4258-8731-780bb8dda6a7`
2. Cada ruta (`/api/bookings`, `/api/catalog/...`, etc.) con ese authorizer adjunto.
3. **Integrations** → apuntan a `http://<ip-privada-backapps>:8080` (el BFF).
4. Prueba para el video:
   ```bash
   curl -i https://1ys8og4lx9.execute-api.us-east-1.amazonaws.com/api/bookings   # 401 sin token
   ```
   Para ver el `iss` real de tu token: en el navegador, F12 → Network → una llamada a `/api/...` → header `Authorization` → pegar el token en https://jwt.ms (no lo muestres completo en el video).

### A8. Entra ID — usuario de prueba con rol menor (P5, P6)
Para demostrar el **rechazo 403**:
1. **Entra ID → Users → New user → Create new user** (ej. `estudiante.prueba@<tenant>`).
2. **Enterprise applications** → la app `12b62be7-…` → **Users and groups → Add user/group** → ese usuario → rol **ESTUDIANTE**.
3. En el video: con ese usuario, entrar a Reportería → el BFF responde **403**. Con tu usuario ADMIN → **200**.

---

## Parte B — Código

> ✅ **Implementada** en la rama `feat/pendientes-eft` (B0–B5). Lo que sigue explica qué se hizo y cómo demostrarlo.
> Extras respecto a lo planificado: los administradores **no permiten borrar la topología del sistema**
> (`cmd.*`, `q.cmd.*`, `bookings.events`, `audit.timeline` y sus DLT → 409), el admin de Kafka consulta el
> **clúster en vivo** (`/cluster`, `/topics/{name}/partitions`, `/consumer-groups`, crear/borrar tópico) y el
> catálogo tiene **"Nuevo recurso"** para ADMIN. Con `CAMPUSLAB_DLQ_CONSUME=false` en notify, los mensajes
> quedan en la DLQ para verlos en la UI de RabbitMQ.
>
> Endpoints de administración (directo a la EC2 backapps, con token de ADMIN):
> - RabbitMQ `:8086/api/admin/rabbitmq/…` → `GET topology`, `POST/DELETE queues`, `POST/DELETE exchanges`, `POST bindings`
> - Kafka `:8087/api/admin/kafka/…` → `GET topics`, `GET cluster`, `GET topics/{name}/partitions`, `GET consumer-groups`, `POST/DELETE topics`

Probar todo en local antes de subir (los compose de `infra/local` ya están listos).

### B0. Bug: los administradores piden `Admin` y Azure manda `ADMIN` (P13, P19)
Spring compara roles distinguiendo mayúsculas → hoy los endpoints de administración responden 403 incluso a un ADMIN.

- `ms-campuslab-rabbitmq/.../web/RabbitTopologyController.java`: las 3 anotaciones
  `@PreAuthorize("hasRole('Admin')")` → `@PreAuthorize("hasRole('ADMIN')")`
- `ms-campuslab-kafka/.../config/SecurityConfig.java` línea 39:
  `.hasRole("Admin")` → `.hasRole("ADMIN")`

### B1. Admin RabbitMQ: exchanges y bindings (P13)
Hoy hay: `GET /topology`, `POST /queues`, `DELETE /queues/{name}`. Faltan crear exchange, crear binding y borrar exchange.

**1. DTOs** en `web/dto/`:
```java
public record CreateExchangeRequest(
        @NotBlank @Pattern(regexp = "^[a-zA-Z0-9_.-]+$") String name,
        @NotBlank @Pattern(regexp = "direct|topic|fanout") String type,
        boolean durable) {}

public record CreateBindingRequest(
        @NotBlank String exchange,
        @NotBlank String queue,
        @NotBlank String routingKey) {}
```

**2. `RabbitAdminService`** — agregar:
```java
public void createExchange(String name, String type, boolean durable) {
    Exchange exchange = new ExchangeBuilder(name, type).durable(durable).build();
    amqpAdmin.declareExchange(exchange);
}

public boolean deleteExchange(String name) {
    return amqpAdmin.deleteExchange(name);
}

public void createBinding(String exchange, String queue, String routingKey) {
    amqpAdmin.declareBinding(
            new Binding(queue, Binding.DestinationType.QUEUE, exchange, routingKey, null));
}
```

**3. `RabbitTopologyController`** — agregar (mismo estilo que `createQueue`):
```java
@PostMapping("/exchanges")
@PreAuthorize("hasRole('ADMIN')")
public ResponseEntity<String> createExchange(@Valid @RequestBody CreateExchangeRequest r) {
    rabbitAdminService.createExchange(r.name(), r.type(), r.durable());
    return ResponseEntity.status(HttpStatus.CREATED).body("Exchange '" + r.name() + "' creado.");
}

@DeleteMapping("/exchanges/{name}")
@PreAuthorize("hasRole('ADMIN')")
public ResponseEntity<String> deleteExchange(@PathVariable String name) {
    return rabbitAdminService.deleteExchange(name)
            ? ResponseEntity.ok("Exchange '" + name + "' eliminado.")
            : ResponseEntity.status(HttpStatus.NOT_FOUND).body("El exchange '" + name + "' no existe.");
}

@PostMapping("/bindings")
@PreAuthorize("hasRole('ADMIN')")
public ResponseEntity<String> createBinding(@Valid @RequestBody CreateBindingRequest r) {
    rabbitAdminService.createBinding(r.exchange(), r.queue(), r.routingKey());
    return ResponseEntity.status(HttpStatus.CREATED)
            .body("Binding " + r.exchange() + " -[" + r.routingKey() + "]-> " + r.queue() + " creado.");
}
```

**4. Demo** (Postman o curl contra `http://<backapps>:8086`, con tu token de ADMIN):
```
POST   /api/admin/rabbitmq/exchanges  {"name":"demo.topic","type":"topic","durable":true}
POST   /api/admin/rabbitmq/queues     {"name":"q.demo","durable":true}
POST   /api/admin/rabbitmq/bindings   {"exchange":"demo.topic","queue":"q.demo","routingKey":"demo.#"}
→ mostrar en la UI de RabbitMQ (:15672) que aparecen
DELETE /api/admin/rabbitmq/queues/q.demo
DELETE /api/admin/rabbitmq/exchanges/demo.topic
```

### B2. DLQ: registro de mensajes no procesados + forzar un fallo (P12)

**1. Forzar un fallo** — en `EmailCommandListener` (y si quieres en Prep/Voucher), reemplazar el `TODO`:
```java
if (payload.path("forceFail").asBoolean(false)) {
    throw new IllegalStateException("Fallo simulado para demo de DLQ");
}
```
El `catch` ya hace `basicNack(tag, false, false)` → RabbitMQ lo manda a `cmd.dead.dlx` → `q.cmd.email.dlq`.

**2. Registrar lo que llega a las DLQ** — nueva clase en `ms-campuslab-notify/.../listener/DlqListener.java`:
```java
@Component
public class DlqListener {
    private static final Logger log = LoggerFactory.getLogger(DlqListener.class);

    @RabbitListener(queues = {"q.cmd.email.dlq", "q.cmd.prep.dlq", "q.cmd.voucher.dlq"})
    public void onDeadLetter(Message message) {
        MessageProperties p = message.getMessageProperties();
        // x-death: cola de origen, motivo (rejected/expired) y cuántas veces murió
        Object xDeath = p.getHeaders().get("x-death");
        log.warn("[DLQ] cola={} motivo={} body={}",
                p.getConsumerQueue(), xDeath, new String(message.getBody(), StandardCharsets.UTF_8));
    }
}
```
> Decisión a tomar: si este listener consume la DLQ, el mensaje **se va de la cola** (queda solo en el log). Si prefieres mostrarlo *dentro* de la DLQ en la UI de RabbitMQ, no lo consumas y usa **Queues → q.cmd.email.dlq → Get messages**, donde se ven los headers `x-death`. Para el video sirve mostrar ambas cosas: primero la UI, luego activar el listener.

**3. Demo**: UI RabbitMQ → **Exchanges → cmd.direct → Publish message**, routing key `email.send`, propiedad `content_type = application/json`, payload:
```json
{"type":"email.test","eventId":"11111111-1111-1111-1111-111111111111",
 "timestamp":"2026-12-04T12:00:00Z","traceId":"t-1","correlationId":"c-1",
 "payload":{"forceFail":true,"email":"demo@duoc.cl"}}
```
→ `docker logs campuslab-notify` muestra el error y luego `[DLQ] cola=q.cmd.email.dlq ...`.

### B3. Frontend: crear reservas y cambiar estado (P3)
Los endpoints ya existen en el BFF:
- `POST /api/bookings` → `{ "resourceId": 1, "requesterId": "<tu correo>", "startTime": "...ISO...", "endTime": "...ISO...", "notes": "..." }`
- `PUT /api/bookings/{id}/status` → `{ "status": "APROBADA" }`

En `CampuLab/src/pages/BookingsPage.tsx`:
1. Botón **"Nueva reserva"** en el `PageHeader` que abre un formulario: selector de recurso (cargar `/api/catalog/resources` con `useApiData`), fecha/hora de inicio y término, notas. `requesterId` = `accounts[0].username`.
2. Enviar con `apiFetch("/api/bookings", { instance, account, method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify(...) })` y luego `reload()`.
3. En cada fila, un botón con la **siguiente acción** según el estado (solo para ADMIN/TECNICO):
   `SOLICITADA → Aprobar → APROBADA → Preparar → EN_PREPARACION → Entregar → EN_USO → Recibir → DEVUELTA`, más **Cancelar** mientras no esté en uso/devuelta.
4. De paso, completar `bookingStatusTone()` en `src/components/status.ts` (colores de los badges).

Esto genera los eventos que llenan **Auditoría** y **Reportería** para el video.

> Antes, cargar recursos al catálogo: `POST /api/catalog/resources` con
> `{"name":"Lab Química 1","type":"LABORATORIO","description":"...","location":"Edificio A","totalStock":1,"availableStock":1,"active":true}`
> (o agregar el formulario de crear recurso en `CatalogPage` para ADMIN).

### B4. Idempotencia por `eventId` (P21)
Kafka entrega "al menos una vez": si el consumidor cae después de guardar y antes de confirmar el offset, el evento llega de nuevo.

En **ms-campuslab-audit**:
1. `AuditEvent`: nueva columna
   ```java
   @Column(name = "event_id", unique = true, length = 36)
   private String eventId;   // + getter/setter
   ```
2. `AuditEventRepository`: `boolean existsByEventId(String eventId);`
3. `AuditEventService.ingest(...)`, al inicio:
   ```java
   String eventId = String.valueOf(envelope.getEventId());
   if (repository.existsByEventId(eventId)) {
       log.info("[AUDIT] Evento duplicado ignorado eventId={}", eventId);
       return null;
   }
   event.setEventId(eventId);
   ```
   (`ddl-auto: update` agrega la columna sola.)
4. Repetir el patrón en **ms-campuslab-report** (`BookingFact`).

La restricción `unique` es la red de seguridad si dos instancias procesan el mismo evento a la vez.

### B5. Admin Kafka: consumer groups y lag (P18, P19)
En `ms-campuslab-kafka`, nuevo endpoint `GET /api/admin/kafka/consumer-groups` usando `AdminClient`:
```java
try (AdminClient admin = AdminClient.create(kafkaAdmin.getConfigurationProperties())) {
    for (ConsumerGroupListing g : admin.listConsumerGroups().all().get()) {
        Map<TopicPartition, OffsetAndMetadata> committed =
                admin.listConsumerGroupOffsets(g.groupId()).partitionsToOffsetAndMetadata().get();
        Map<TopicPartition, OffsetSpec> latestReq = committed.keySet().stream()
                .collect(Collectors.toMap(tp -> tp, tp -> OffsetSpec.latest()));
        var latest = admin.listOffsets(latestReq).all().get();
        // lag = latest.get(tp).offset() - committed.get(tp).offset()
    }
}
```
Devolver por grupo → tópico → partición: `currentOffset`, `logEndOffset`, `lag`. Es lo mismo que muestra Kafka UI en **Consumers**, pero desde tu microservicio.

### B6. Subir y desplegar
```bash
git checkout -b feat/pendientes-eft
git add -A && git commit -m "..."
git push -u origin feat/pendientes-eft
```
PR → merge → en cada EC2 `git pull` y el comando de A5/A6 que corresponda.

---

## Parte C — Grabar el video (≥ 15 min, individual)

**Hilo conductor:** una reserva de un laboratorio, de principio a fin.

| Min | Qué mostrar | Puntos |
|---|---|---|
| 0–2 | Diagrama: Front → API Gateway (JWT) → BFF → microservicios → Oracle / RabbitMQ / Kafka | P1 |
| 2–4 | Entra ID: App Registration, App Roles, asignación de usuarios. Login MSAL (redirect, OIDC, token con `roles`) | P5 |
| 4–5 | API Gateway: rutas, integración, authorizer JWT. `curl` sin token → 401 | P4 |
| 5–6 | BFF `SecurityConfig`: 401 / 403 (usuario ESTUDIANTE en Reportería) / 200 (ADMIN) | P6 |
| 6–9 | **Crear reserva** en el front → código de `BookingController`/`BookingService` → fila en Oracle | P2, P3, P7 |
| 9–11 | **Aprobar** → `BookingCommandPublisher` → `cmd.direct`/`cmd.topic` → `q.cmd.email`/`q.cmd.prep` → logs de notify. Clúster 2 nodos, mirroring, botar un nodo | P9, P10, P11 |
| 11–12 | Forzar fallo → DLQ → registro. Admin RabbitMQ: crear/borrar cola, exchange, binding | P12, P13 |
| 12–15 | Evento a `bookings.events` (clave = bookingId → misma partición). Kafka UI: 3 brokers, tópicos 3×3, consumer groups, offset y lag. Botar un broker → ISR | P14–P18 |
| 15–16 | Admin Kafka; Auditoría y Reportería llenas en el front | P19 |
| 16–18 | RabbitMQ (comandos, una sola entrega, DLQ) vs Kafka (log, relectura, varios consumer groups). Seguridad, escalabilidad, resiliencia, idempotencia (`eventId`), reproducibilidad (Docker Compose) | P20, P21 |

No mostrar tokens completos, contraseñas ni la llave `.pem`.
