package vn.edu.uth.smartward.rag;

import lombok.Data;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Per-embedding-model RAG abstention/gray-zone threshold configuration and configurable confusable-pair list.
 */
@Data
@Component
@ConfigurationProperties(prefix = "smartward.rag")
public class RagThresholdConfig {

    public static final List<String> DEFAULT_CONFUSABLE_PAIRS = List.of(
            "TTHC-BT-01:TTHC-BT-02",
            "TTHC-BT-02:TTHC-BT-04",
            "TTHC-BT-01:TTHC-BT-04",
            "TTHC-CT-01:TTHC-CT-02",
            "TTHC-CT-01:TTHC-HT-04",
            "TTHC-HT-03:TTHC-HT-13",
            "TTHC-HT-05:TTHC-HT-07",
            "TTHC-CR-03:TTHC-CR-06",
            "TTHC-CR-01:TTHC-CR-06",
            "TTHC-HT-11:TTHC-HT-13",
            "TTHC-HT-11:TTHC-HT-03"
    );

    private Map<String, ModelThreshold> modelThresholds = new HashMap<>();
    private List<String> confusablePairs = new ArrayList<>(DEFAULT_CONFUSABLE_PAIRS);

    @Data
    public static class ModelThreshold {
        private double theta = 0.78;
        private double thetaLower = 0.42;
    }

    public record ResolvedThresholds(double theta, double thetaLower, String sourceModel) {}

    public boolean isConfusablePair(String codeA, String codeB) {
        return isConfiguredConfusablePair(this.confusablePairs, codeA, codeB);
    }

    public static boolean isConfiguredConfusablePair(List<String> pairs, String codeA, String codeB) {
        if (codeA == null || codeB == null || codeA.isBlank() || codeB.isBlank()) {
            return false;
        }
        String a = codeA.trim().toUpperCase(Locale.ROOT);
        String b = codeB.trim().toUpperCase(Locale.ROOT);
        if (a.equals(b)) {
            return false;
        }
        List<String> effective = (pairs != null && !pairs.isEmpty()) ? pairs : DEFAULT_CONFUSABLE_PAIRS;
        for (String pair : effective) {
            if (pair == null || pair.isBlank()) continue;
            String[] parts = pair.trim().toUpperCase(Locale.ROOT).split("[:|,\\s]+");
            if (parts.length == 2) {
                if ((parts[0].equals(a) && parts[1].equals(b)) || (parts[0].equals(b) && parts[1].equals(a))) {
                    return true;
                }
            }
        }
        return false;
    }

    public ResolvedThresholds resolve(String embeddingModelId, double fallbackTheta, double fallbackThetaLower) {
        if (embeddingModelId == null || embeddingModelId.isBlank() || modelThresholds == null || modelThresholds.isEmpty()) {
            return new ResolvedThresholds(fallbackTheta, fallbackThetaLower, "default");
        }
        String trimmed = embeddingModelId.trim();
        ModelThreshold exact = modelThresholds.get(trimmed);
        if (exact != null) {
            return validateAndBuild(exact, fallbackTheta, fallbackThetaLower, trimmed);
        }
        String normalizedLookup = trimmed.toLowerCase(Locale.ROOT);
        for (Map.Entry<String, ModelThreshold> entry : modelThresholds.entrySet()) {
            if (entry.getKey() != null && entry.getKey().trim().toLowerCase(Locale.ROOT).equals(normalizedLookup)
                    && entry.getValue() != null) {
                return validateAndBuild(entry.getValue(), fallbackTheta, fallbackThetaLower, entry.getKey().trim());
            }
        }
        return new ResolvedThresholds(fallbackTheta, fallbackThetaLower, "default");
    }

    private static ResolvedThresholds validateAndBuild(ModelThreshold cfg,
                                                       double fallbackTheta,
                                                       double fallbackThetaLower,
                                                       String matchedKey) {
        double th = (cfg.getTheta() > 0 && cfg.getTheta() <= 1.0) ? cfg.getTheta() : fallbackTheta;
        double tl = (cfg.getThetaLower() > 0 && cfg.getThetaLower() < th) ? cfg.getThetaLower() : fallbackThetaLower;
        return new ResolvedThresholds(th, tl, matchedKey);
    }
}
