package br.gov.fnsrepasses.modelo;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Pattern;

public final class MunicipiosAlagoas {
    public static final Municipio FUNDO_ESTADUAL = new Municipio("AL", "Fundo Estadual de Saúde de Alagoas");
    private static final Pattern ACENTOS = Pattern.compile("\\p{M}+");
    private static final Pattern ESPACOS = Pattern.compile("[\\p{Z}\\s]+");
    private static final List<Municipio> MUNICIPIOS = carregar();
    private static final Map<String, Municipio> INDICE = indexar();

    private MunicipiosAlagoas() {
    }

    public record Municipio(String codigo, String nome) {
    }

    public static List<Municipio> listar() {
        return MUNICIPIOS;
    }

    public static Optional<Municipio> procurar(String codigoOuNome) {
        return Optional.ofNullable(INDICE.get(normalizar(codigoOuNome)));
    }

    public static String normalizar(String texto) {
        String semAcentos = ACENTOS.matcher(Normalizer.normalize(texto, Normalizer.Form.NFD)).replaceAll("");
        return ESPACOS.matcher(semAcentos).replaceAll(" ").strip().toUpperCase(Locale.ROOT);
    }

    private static Map<String, Municipio> indexar() {
        var indice = new LinkedHashMap<String, Municipio>();
        for (Municipio municipio : MUNICIPIOS) {
            indice.put(municipio.codigo(), municipio);
            indice.put(municipio.codigo().substring(0, 6), municipio);
            indice.put(normalizar(municipio.nome()), municipio);
        }
        indice.put(FUNDO_ESTADUAL.codigo(), FUNDO_ESTADUAL);
        indice.put(normalizar(FUNDO_ESTADUAL.nome()), FUNDO_ESTADUAL);
        return Map.copyOf(indice);
    }

    private static List<Municipio> carregar() {
        InputStream recurso = MunicipiosAlagoas.class.getResourceAsStream("/br/gov/fnsrepasses/municipios-al.tsv");
        if (recurso == null) {
            throw new IllegalStateException("Cadastro dos municípios de Alagoas ausente");
        }
        try (var leitor = new BufferedReader(new InputStreamReader(recurso, StandardCharsets.UTF_8))) {
            return leitor.lines().map(linha -> {
                String[] colunas = linha.split("\\t", 2);
                return new Municipio(colunas[0], colunas[1]);
            }).toList();
        } catch (IOException e) {
            throw new IllegalStateException("Falha ao ler o cadastro do IBGE", e);
        }
    }
}
