package vn.edu.uth.smartward.rag;

import lombok.Data;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/**
 * Per-embedding-model RAG abstention/gray-zone threshold configuration.
 * Defaults to (fallbackTheta=0.78, fallbackThetaLower=0.42) unless an explicit entry
 * is approved and configured for a specific embedding_model under smartward.rag.model-thresholds.
 */
@Data
@Component
@ConfigurationProperties(prefix = "smartward.rag")
public class RagThresholdConfig {

    private Map<String, ModelThreshold> modelThresholds = new HashMap<>();

    @Data
    public static class ModelThreshold {
        private double theta = 0.78;
        private double thetaLower = 0.42;
    }

    public record ResolvedThresholds(double theta, double thetaLower, String sourceModel) {}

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
