package CampusLab.ms_campuslab_notify.listener;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.amqp.core.Message;
import org.springframework.amqp.core.MessageProperties;
import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.stereotype.Component;

import com.rabbitmq.client.Channel;

import CampusLab.ms_campuslab_notify.config.RabbitQueues;

/**
 * Registro de mensajes no procesados (DLQ).
 *
 * Cuando un listener de q.cmd.email/prep/voucher hace NACK sin requeue, RabbitMQ
 * re-publica el mensaje en cmd.dead.dlx y llega a la *.dlq correspondiente,
 * agregando el header "x-death" (cola de origen, motivo, cantidad de veces).
 * Este listener deja constancia de cada uno en el log con nivel WARN.
 *
 * Con campuslab.dlq.consume=false (env CAMPUSLAB_DLQ_CONSUME=false) el listener
 * no arranca y los mensajes quedan en la DLQ para inspeccionarlos en la UI de
 * RabbitMQ (Queues -> q.cmd.*.dlq -> Get messages).
 */
@Component
public class DeadLetterListener {

    private static final Logger log = LoggerFactory.getLogger(DeadLetterListener.class);

    @RabbitListener(
            queues = {RabbitQueues.EMAIL_DLQ, RabbitQueues.PREP_DLQ, RabbitQueues.VOUCHER_DLQ},
            autoStartup = "${campuslab.dlq.consume:true}")
    public void onDeadLetter(Message message, Channel channel) throws IOException {
        MessageProperties props = message.getMessageProperties();
        DeathInfo death = DeathInfo.from(props.getHeaders().get("x-death"));

        log.warn("[DLQ] Mensaje no procesado -> dlq={} colaOrigen={} motivo={} intentos={} routingKeys={} body={}",
                props.getConsumerQueue(), death.queue(), death.reason(), death.count(), death.routingKeys(),
                new String(message.getBody(), StandardCharsets.UTF_8));

        // Registrado: se confirma para que no se acumule. No se reprocesa automáticamente
        // (eso requeriría corregir la causa primero; reintentar a ciegas repetiría el error).
        channel.basicAck(props.getDeliveryTag(), false);
    }

    /** Primer elemento del header x-death que agrega RabbitMQ al dead-letterear. */
    record DeathInfo(Object queue, Object reason, Object count, Object routingKeys) {

        static DeathInfo from(Object header) {
            if (header instanceof List<?> list && !list.isEmpty() && list.get(0) instanceof Map<?, ?> first) {
                return new DeathInfo(first.get("queue"), first.get("reason"), first.get("count"), first.get("routing-keys"));
            }
            return new DeathInfo("?", "?", "?", "?");
        }
    }
}
