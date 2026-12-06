package br.gov.fnsrepasses.banco;

import br.gov.fnsrepasses.modelo.TipoConsulta;

import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;

public record FiltroConsulta(Integer ano, Integer mes, YearMonth de, YearMonth ate,
                             String municipio, List<Integer> tiposConsulta,
                             List<String> blocos, List<String> tiposRepasse, String busca,
                             List<String> componentes, List<String> acoes,
                             List<String> documentos, String entidade, List<String> esferas,
                             List<String> processos, List<String> propostas, List<String> portarias,
                             List<String> ordensBancarias, LocalDate dataObDe, LocalDate dataObAte) {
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
        if (dataObDe != null && dataObAte != null && dataObDe.isAfter(dataObAte)) {
            throw new IllegalArgumentException("A data inicial da ordem bancária deve ser anterior ou igual à data final.");
        }
        tiposConsulta = List.copyOf(tiposConsulta);
        tiposConsulta.forEach(TipoConsulta::deId);
        blocos = List.copyOf(blocos);
        tiposRepasse = List.copyOf(tiposRepasse);
        busca = busca == null || busca.isBlank() ? null : busca.strip();
        componentes = List.copyOf(componentes);
        acoes = List.copyOf(acoes);
        documentos = validarDigitos(documentos, "documento");
        entidade = entidade == null || entidade.isBlank() ? null : entidade.strip();
        esferas = List.copyOf(esferas);
        processos = validarDigitos(processos, "processo");
        propostas = validarDigitos(propostas, "proposta");
        portarias = List.copyOf(portarias);
        ordensBancarias = List.copyOf(ordensBancarias);
    }

    private static List<String> validarDigitos(List<String> valores, String campo) {
        List<String> copia = List.copyOf(valores);
        for (String valor : copia) {
            if (valor == null || valor.replaceAll("[^0-9]+", "").isEmpty()) {
                throw new IllegalArgumentException("Informe dígitos válidos para o filtro " + campo + ".");
            }
        }
        return copia;
    }

    public FiltroConsulta(Integer ano, Integer mes, YearMonth de, YearMonth ate,
                          String municipio, List<Integer> tiposConsulta,
                          List<String> blocos, List<String> tiposRepasse, String busca) {
        this(ano, mes, de, ate, municipio, tiposConsulta, blocos, tiposRepasse, busca,
                List.of(), List.of(), List.of(), null, List.of(),
                List.of(), List.of(), List.of(), List.of(), null, null);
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
