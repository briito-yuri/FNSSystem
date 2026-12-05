package br.gov.fnsrepasses.modelo;

import java.time.YearMonth;
import java.util.List;
import java.util.Objects;

public record Particao(int ano, int mes, int tipoConsulta, String fonte, List<Repasse> repasses) {
    public Particao {
        YearMonth.of(ano, mes);
        TipoConsulta.deId(tipoConsulta);
        Objects.requireNonNull(fonte, "Fonte");
        repasses = List.copyOf(repasses);
    }

    public Particao(int ano, int mes, String fonte, List<Repasse> repasses) {
        this(ano, mes, TipoConsulta.FUNDO_A_FUNDO.id(), fonte, repasses);
    }
}
