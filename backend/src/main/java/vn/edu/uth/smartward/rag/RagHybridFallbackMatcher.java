package vn.edu.uth.smartward.rag;

import lombok.extern.slf4j.Slf4j;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Optional;

/**
 * Extracted from RagQueryService (TASK-019) & hardened in TASK-050:
 * - Enforces identical ACTIVE status, effective_date <= CURRENT_DATE, ACL visibility_scope,
 *   and ward_code filters as vector & FTS retrieval.
 * - Removes hardcoded 0.92 score: computes bounded conservative lexical score in [0.54, 0.72]
 *   (within gray-zone [0.42, 0.78)) so uncalibrated keyword matches suggest the procedure / ask
 *   the citizen to clarify instead of bypassing the theta=0.78 safety guardrail.
 */
@Slf4j
final class RagHybridFallbackMatcher {

    private RagHybridFallbackMatcher() {}

    record SimpleLegalChunkMatch(
            Long id,
            String chunkCode,
            String chunkType,
            String title,
            String content,
            String legalReference,
            String procedureCode,
            String procedureName,
            Double similarityScore
    ) implements LegalChunkMatch {
        @Override public Long getId() { return id; }
        @Override public String getChunkCode() { return chunkCode; }
        @Override public String getChunkType() { return chunkType; }
        @Override public String getTitle() { return title; }
        @Override public String getContent() { return content; }
        @Override public String getLegalReference() { return legalReference; }
        @Override public String getProcedureCode() { return procedureCode; }
        @Override public String getProcedureName() { return procedureName; }
        @Override public Double getSimilarityScore() { return similarityScore; }
    }

    static List<LegalChunkMatch> tryHybridProcedureKeywordMatch(String query,
                                                                AdminProcedureRepository procedureRepository,
                                                                LegalChunkRepository chunkRepository) {
        return tryHybridProcedureKeywordMatch(query, procedureRepository, chunkRepository, false, null);
    }

    static List<LegalChunkMatch> tryHybridProcedureKeywordMatch(String query,
                                                                AdminProcedureRepository procedureRepository,
                                                                LegalChunkRepository chunkRepository,
                                                                boolean includeOfficerScope,
                                                                String wardCode) {
        if (query == null || query.isBlank() || procedureRepository == null || chunkRepository == null) {
            return Collections.emptyList();
        }
        HybridMatchSpec matchSpec = matchProcedureCodes(query);
        if (matchSpec == null || matchSpec.procedureCodes().isEmpty()) {
            return Collections.emptyList();
        }

        List<LegalChunkMatch> allMatches = new ArrayList<>();
        List<String> codes = matchSpec.procedureCodes();
        for (int idx = 0; idx < codes.size(); idx++) {
            String matchedCode = codes.get(idx);
            Optional<AdminProcedure> procOpt = procedureRepository.findByProcedureCode(matchedCode);
            if (procOpt.isEmpty() && "TTHC-HT-13".equals(matchedCode)) {
                procOpt = procedureRepository.findByProcedureCode("TTHC-HT-03");
            }
            if (procOpt.isEmpty()) {
                continue;
            }

            AdminProcedure proc = procOpt.get();
            if (proc.getStatus() != null && !"ACTIVE".equalsIgnoreCase(proc.getStatus().trim())) {
                log.info("Hybrid Keyword Match skipped inactive procedure '{}' (status={})",
                        proc.getProcedureCode(), proc.getStatus());
                continue;
            }

            List<LegalChunk> scopedChunks = loadAndFilterScopedChunks(
                    chunkRepository, proc.getId(), includeOfficerScope, wardCode);
            List<LegalChunk> rawAllChunks = chunkRepository.findByProcedureId(proc.getId());

            // If chunks exist in DB for this procedure, but ALL were excluded by status/date/ACL/ward filters,
            // strictly return empty for this procedure rather than synthesizing an unscoped overview.
            if (scopedChunks.isEmpty() && rawAllChunks != null && !rawAllChunks.isEmpty()) {
                log.info("Hybrid Keyword Match excluded all {} chunks of '{}' due to scope/ACL/effectiveDate filters.",
                        rawAllChunks.size(), proc.getProcedureCode());
                continue;
            }

            double baseScore = computeConservativeKeywordScore(query, proc, matchSpec.broadFamily());
            double calibratedGrayScore = matchSpec.broadFamily()
                    ? Math.max(0.54, baseScore - (idx * 0.02))
                    : baseScore;
            log.info("Hybrid Keyword Match: mapped query '{}' to procedure '{}' ({}) with {} scoped chunks, score={}",
                    RagPromptAndCitationHelper.truncate(query, 40),
                    proc.getProcedureName(), proc.getProcedureCode(), scopedChunks.size(),
                    String.format(Locale.US, "%.3f", calibratedGrayScore));

            if (!scopedChunks.isEmpty()) {
                List<LegalChunk> sortedChunks = new ArrayList<>(scopedChunks);
                sortedChunks.sort(Comparator.comparingInt(c -> chunkTypePriority(c.getChunkType())));
                for (LegalChunk c : sortedChunks) {
                    allMatches.add(new SimpleLegalChunkMatch(
                            c.getId(), c.getChunkCode(), c.getChunkType(), c.getTitle(),
                            c.getContent(), c.getLegalReference(),
                            proc.getProcedureCode(), proc.getProcedureName(), calibratedGrayScore
                    ));
                }
            } else {
                allMatches.add(new SimpleLegalChunkMatch(
                        proc.getId(),
                        proc.getProcedureCode() + "_CHUNK_001",
                        "OVERVIEW",
                        "Tổng quan " + proc.getProcedureName(),
                        "Thủ tục: " + proc.getProcedureName()
                                + ". Cơ quan giải quyết: " + (proc.getAgency() != null ? proc.getAgency() : "UBND cấp xã / phường")
                                + ". Thời hạn giải quyết: " + (proc.getProcessingTime() != null ? proc.getProcessingTime() : "Theo quy định")
                                + ". Lệ phí: " + (proc.getFee() != null ? proc.getFee() : "Miễn phí / theo quy định")
                                + ". Thực hiện tại Bộ phận Tiếp nhận và Trả kết quả (Một cửa).",
                        proc.getProcedureName(),
                        proc.getProcedureCode(),
                        proc.getProcedureName(),
                        calibratedGrayScore
                ));
            }
        }
        return allMatches;
    }

    private static List<LegalChunk> loadAndFilterScopedChunks(LegalChunkRepository chunkRepository,
                                                              Long procedureId,
                                                              boolean includeOfficerScope,
                                                              String wardCode) {
        List<LegalChunk> candidates = null;
        try {
            candidates = chunkRepository.findScopedActiveChunksByProcedureId(procedureId, includeOfficerScope, wardCode);
        } catch (Exception ex) {
            log.debug("Scoped native query unavailable, falling back to in-memory scope filter: {}", ex.getMessage());
        }
        if (candidates == null || candidates.isEmpty()) {
            candidates = chunkRepository.findByProcedureId(procedureId);
        }
        if (candidates == null || candidates.isEmpty()) {
            return Collections.emptyList();
        }
        LocalDate today = LocalDate.now();
        String normWard = (wardCode != null && !wardCode.isBlank()) ? wardCode.trim() : null;

        List<LegalChunk> filtered = new ArrayList<>();
        for (LegalChunk c : candidates) {
            if (c == null) continue;
            if (c.getStatus() != null && !"ACTIVE".equalsIgnoreCase(c.getStatus().trim())) continue;
            if (c.getEffectiveDate() != null && c.getEffectiveDate().isAfter(today)) continue;

            String vis = c.getVisibilityScope() != null ? c.getVisibilityScope().trim() : "PUBLIC";
            boolean visAllowed = "PUBLIC".equalsIgnoreCase(vis)
                    || (includeOfficerScope && "OFFICER_ONLY".equalsIgnoreCase(vis));
            if (!visAllowed) continue;

            String chunkWard = c.getWardCode() != null ? c.getWardCode().trim() : "";
            if (!chunkWard.isEmpty() && normWard != null && !chunkWard.equalsIgnoreCase(normWard)) continue;
            if (!chunkWard.isEmpty() && normWard == null) continue;

            filtered.add(c);
        }
        return filtered;
    }

    /**
     * Computes a bounded lexical confidence score strictly inside the gray-zone [0.54, 0.72]
     * (< theta=0.78, >= theta_lower=0.42) while keyword scoring remains uncalibrated,
     * so keyword-only hits suggest the procedure / ask for clarification rather than
     * bypassing the 0.78 legal abstention guardrail.
     */
    static double computeConservativeKeywordScore(String query, AdminProcedure proc) {
        return computeConservativeKeywordScore(query, proc, false);
    }

    static double computeConservativeKeywordScore(String query, AdminProcedure proc, boolean broadFamily) {
        if (broadFamily) {
            return 0.58;
        }
        String normQ = LegalChunkReranker.normalizeAscii(query);
        String normProc = LegalChunkReranker.normalizeAscii(
                (proc.getProcedureName() != null ? proc.getProcedureName() : "") + " "
                        + (proc.getProcedureCode() != null ? proc.getProcedureCode() : ""));
        double score = 0.56;
        if (proc.getProcedureCode() != null && normQ.contains(proc.getProcedureCode().toLowerCase(Locale.ROOT))) {
            score += 0.10;
        }
        int matchedIntentTerms = 0;
        for (String term : List.of(
                "ho so", "giay to", "le phi", "thoi han", "bao lau", "noi nop", "o dau", "dieu kien",
                "dang ky", "thu tuc", "huong", "nhan tien", "nhan tro cap", "hang thang", "muc huong")) {
            if (normQ.contains(term)) matchedIntentTerms++;
        }
        score += Math.min(0.06, matchedIntentTerms * 0.03);
        if (normQ.split("\\s+").length <= 3 && matchedIntentTerms == 0 && !normProc.isBlank()) {
            score = Math.min(score, 0.58);
        }
        return Math.max(0.54, Math.min(0.72, score));
    }

    private record HybridMatchSpec(List<String> procedureCodes, boolean broadFamily) {}

    private static int chunkTypePriority(String chunkType) {
        if (chunkType == null) return 3;
        return switch (chunkType.trim().toUpperCase(Locale.ROOT)) {
            case "OVERVIEW" -> 0;
            case "REQUIRED_DOCUMENTS", "REQUIRED_DOCS" -> 1;
            case "PROCESS_STEP" -> 2;
            case "LEGAL_BASIS" -> 4;
            default -> 3;
        };
    }

    private static HybridMatchSpec matchProcedureCodes(String query) {
        String norm = LegalChunkReranker.normalizeAscii(query);
        boolean isInsuranceOos = norm.contains("bao hiem")
                || norm.matches(".*\\bbhxh\\b.*")
                || norm.contains("that nghiep")
                || norm.contains("thai san")
                || norm.contains("om dau");
        boolean isIpOos = norm.contains("so huu tri tue")
                || norm.contains("cuc so huu")
                || norm.contains("bao ho nhan hieu")
                || norm.contains("nhan hieu")
                || norm.contains("thuong hieu doc quyen")
                || norm.contains("ban quyen")
                || norm.contains("sang che")
                || norm.contains("kieu dang cong nghiep");

        if (norm.contains("khai sinh") || norm.contains("chung sinh") || norm.contains("sinh con") || norm.contains("moi sinh")) {
            return new HybridMatchSpec(List.of("TTHC-HT-01"), false);
        } else if (norm.contains("ket hon") || norm.contains("hon thu") || norm.contains("gia thu") || norm.contains("lay vo") || norm.contains("lay chong")) {
            return new HybridMatchSpec(List.of("TTHC-HT-02"), false);
        } else if (norm.contains("khai tu") || norm.contains("giay chung tu") || norm.contains("bao tu") || norm.contains("nguoi mat") || norm.contains("nguoi chet")) {
            return new HybridMatchSpec(List.of("TTHC-HT-13"), false);
        } else if (norm.contains("trich luc") || norm.contains("xin lai khai sinh") || norm.contains("xin lai ket hon")) {
            return new HybridMatchSpec(List.of("TTHC-HT-04"), false);
        } else if (norm.contains("doc than") || norm.contains("tinh trang hon nhan") || norm.contains("chua ket hon")) {
            return new HybridMatchSpec(List.of("TTHC-HT-11"), false);
        } else if (norm.contains("chung thuc chu ky") || norm.contains("lan tay") || norm.contains("diem chi")) {
            return new HybridMatchSpec(List.of("TTHC-CT-02"), false);
        } else if (norm.contains("sao y") || norm.contains("chung thuc ban sao") || norm.contains("chung giay")) {
            return new HybridMatchSpec(List.of("TTHC-CT-01"), false);
        } else if (!isInsuranceOos && (norm.contains("mai tang") || norm.contains("chet co tro cap"))) {
            return norm.contains("huu tri")
                    ? new HybridMatchSpec(List.of("TTHC-BT-04", "TTHC-BT-02"), false)
                    : new HybridMatchSpec(List.of("TTHC-BT-02", "TTHC-BT-04"), false);
        } else if (!isInsuranceOos && (norm.contains("co so tro giup") || norm.contains("vao co so")
                || norm.contains("nuoi duong tap trung") || norm.contains("dac biet kho khan"))) {
            return new HybridMatchSpec(List.of("TTHC-BT-03", "TTHC-BT-01"), false);
        } else if (!isInsuranceOos && !isIpOos && (norm.contains("tien gia") || norm.contains("tro cap nguoi cao tuoi")
                || norm.contains("tro cap xa hoi") || norm.contains("tro cap hang thang")
                || norm.contains("tro cap huu tri") || norm.contains("huu tri")
                || norm.contains("nguoi khuyet tat") || norm.contains("nhan tien")
                || norm.contains("nhan tro cap") || norm.contains("tien tro cap")
                || norm.contains("huong tro cap") || norm.contains("ho tro hang thang")
                || norm.matches(".*\\bbtxh\\b.*") || norm.contains("tk-btxh"))) {
            return new HybridMatchSpec(List.of("TTHC-BT-01"), false);
        } else if (!isInsuranceOos && (norm.contains("bao tro") || norm.contains("tro giup xa hoi"))) {
            return new HybridMatchSpec(List.of("TTHC-BT-01", "TTHC-BT-02", "TTHC-BT-03"), true);
        } else if (norm.contains("ct01") || norm.contains("thuong tru") || norm.contains("nhap ho khau") || norm.contains("nhap khau")) {
            return new HybridMatchSpec(List.of("TTHC-CR-01"), false);
        } else if (norm.contains("tam tru")) {
            return new HybridMatchSpec(List.of("TTHC-CR-03"), false);
        } else if (norm.contains("luu tru")) {
            return new HybridMatchSpec(List.of("TTHC-CR-06"), false);
        } else if (norm.contains("tam vang")) {
            return new HybridMatchSpec(List.of("TTHC-CR-07"), false);
        } else if (norm.contains("bien dong dat") || norm.contains("sang ten dat")
                || norm.contains("chuyen nhuong quyen su dung") || norm.contains("tang cho dat")) {
            return new HybridMatchSpec(List.of("TTHC-DC-01"), false);
        } else if (norm.contains("so do") || norm.contains("cap so") || norm.contains("dang ky dat dai")) {
            return new HybridMatchSpec(List.of("TTHC-DC-02"), false);
        } else if (norm.contains("giay phep xay dung") || norm.contains("xin phep xay nha") || norm.contains("xay dung nha o")) {
            return new HybridMatchSpec(List.of("TTHC-XD-01"), false);
        }
        return null;
    }
}
