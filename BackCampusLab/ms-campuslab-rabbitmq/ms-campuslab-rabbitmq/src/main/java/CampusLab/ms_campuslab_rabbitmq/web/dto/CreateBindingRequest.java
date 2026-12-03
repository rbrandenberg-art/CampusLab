package CampusLab.ms_campuslab_rabbitmq.web.dto;

import jakarta.validation.constraints.NotBlank;

public record CreateBindingRequest(
        @NotBlank(message = "El exchange es obligatorio")
        String exchange,

        @NotBlank(message = "La cola es obligatoria")
        String queue,

        @NotBlank(message = "La routing key es obligatoria (en topic puede ser un patrón: email.*, prep.#)")
        String routingKey
) {
}
