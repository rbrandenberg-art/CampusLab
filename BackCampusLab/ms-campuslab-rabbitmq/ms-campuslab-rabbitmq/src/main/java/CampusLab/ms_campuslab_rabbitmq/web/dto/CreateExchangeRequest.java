package CampusLab.ms_campuslab_rabbitmq.web.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

public record CreateExchangeRequest(
        @NotBlank(message = "El nombre del exchange es obligatorio")
        @Pattern(regexp = "^[a-zA-Z0-9_.-]+$", message = "Solo letras, números, guiones y puntos.")
        String name,

        @NotBlank(message = "El tipo es obligatorio")
        @Pattern(regexp = "direct|topic|fanout", message = "Tipo inválido: direct, topic o fanout.")
        String type,

        boolean durable
) {
}
