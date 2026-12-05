package br.gov.fnsrepasses.modelo;

import java.util.Arrays;
import java.util.List;

public enum TipoConsulta {
    FUNDO_A_FUNDO(2, "Fundo a Fundo"),
    OUTROS_PAGAMENTOS(3, "Outros Pagamentos");

    private final int id;
    private final String nome;

    TipoConsulta(int id, String nome) {
        this.id = id;
        this.nome = nome;
    }

    public int id() {
        return id;
    }

    public String nome() {
        return nome;
    }

    public static TipoConsulta deId(int id) {
        for (TipoConsulta modalidade : values()) {
            if (modalidade.id == id) {
                return modalidade;
            }
        }
        throw new IllegalArgumentException("Use tipo de consulta 2 (Fundo a Fundo) ou 3 (Outros Pagamentos)");
    }

    public static List<Integer> ids() {
        return Arrays.stream(values()).map(TipoConsulta::id).toList();
    }
}
