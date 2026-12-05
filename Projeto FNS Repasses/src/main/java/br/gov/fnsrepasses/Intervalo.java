package br.gov.fnsrepasses;

import java.time.DateTimeException;
import java.time.YearMonth;
import java.util.regex.Pattern;

final class Intervalo {
    private static final Pattern ANO_MES = Pattern.compile("[0-9]{4}(-[0-9]{2})?");

    private Intervalo() {}

    static YearMonth inicio(String valor) {
        return ler(valor, 1, null);
    }

    static YearMonth fim(String valor, YearMonth mesAtual) {
        return ler(valor, 12, mesAtual);
    }

    private static YearMonth ler(String valor, int mesPadrao, YearMonth mesAtual) {
        if (valor == null) {
            return null;
        }
        if (!ANO_MES.matcher(valor).matches()) {
            throw new DateTimeException("Use as datas no formato AAAA ou AAAA-MM");
        }
        int ano = Integer.parseInt(valor.substring(0, 4));
        if (ano == 0) {
            throw new DateTimeException("O ano deve ser positivo");
        }
        if (valor.length() > 4) {
            return YearMonth.parse(valor);
        }
        if (mesAtual != null && ano == mesAtual.getYear()) {
            return mesAtual;
        }
        return YearMonth.of(ano, mesPadrao);
    }
}
