package br.gov.fnsrepasses.fonte;

import br.gov.fnsrepasses.modelo.Particao;

import java.io.IOException;
import java.time.YearMonth;

@FunctionalInterface
public interface FonteRepasses {
    Particao buscar(YearMonth periodo, int tipoConsulta) throws IOException, InterruptedException;
}
