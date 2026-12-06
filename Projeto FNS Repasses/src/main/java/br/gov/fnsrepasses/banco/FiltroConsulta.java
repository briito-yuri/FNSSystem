package br.gov.fnsrepasses.banco;

import br.gov.fnsrepasses.modelo.TipoConsulta;

import java.time.YearMonth;
import java.util.List;

public record FiltroConsulta(Integer ano, Integer mes, YearMonth de, YearMonth ate,
                             String municipio, List<Integer> tiposConsulta,
                             List<String> blocos, List<String> tiposRepasse, String busca) {
    public FiltroConsulta {
        if (ano != null && (ano < 1 || ano > 9999)) {
            throw new IllegalArgumentException("O ano deve estar entre 0001 e 9999.");
        }
        if (mes != null && (mes < 1 || mes > 12)) {
            throw new IllegalArgumentException("O mês deve estar entre 1 e 12.");
        }
        if (de != null && ate != null && de.isAfter(ate)) {
            throw new IllegalArgumentException("A data inicial deve ser anterior ou igual à data final.");
        }
        tiposConsulta = List.copyOf(tiposConsulta);
        tiposConsulta.forEach(TipoConsulta::deId);
        blocos = List.copyOf(blocos);
        tiposRepasse = List.copyOf(tiposRepasse);
        busca = busca == null || busca.isBlank() ? null : busca.strip();
    }

    public FiltroConsulta(Integer ano, Integer mes, YearMonth de, YearMonth ate,
                          String municipio, List<Integer> tiposConsulta,
                          List<String> blocos, List<String> tiposRepasse) {
        this(ano, mes, de, ate, municipio, tiposConsulta, blocos, tiposRepasse, null);
    }

    public FiltroConsulta(Integer ano, Integer mes, String municipio, String bloco, String tipoRepasse) {
        this(ano, mes, null, null, municipio, List.of(), bloco == null ? List.of() : List.of(bloco),
                tipoRepasse == null ? List.of() : List.of(tipoRepasse), null);
    }

    public FiltroConsulta(Integer ano, Integer mes, String municipio, List<Integer> tiposConsulta,
                          List<String> blocos, List<String> tiposRepasse) {
        this(ano, mes, null, null, municipio, tiposConsulta, blocos, tiposRepasse, null);
    }
}
