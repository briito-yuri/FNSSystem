package br.gov.fnsrepasses.modelo;

import java.util.Map;
import java.util.Objects;

public record Repasse(
        String codigoMunicipio,
        String municipio,
        String bloco,
        String tipoRepasse,
        Long brutoCentavos,
        Long descontoCentavos,
        long liquidoCentavos,
        Map<String, String> detalhes
) {
    public Repasse {
        Objects.requireNonNull(codigoMunicipio, "Código do município");
        Objects.requireNonNull(municipio, "Município");
        Objects.requireNonNull(bloco, "Bloco");
        Objects.requireNonNull(tipoRepasse, "Tipo de repasse");
        detalhes = Map.copyOf(detalhes);
    }
}
