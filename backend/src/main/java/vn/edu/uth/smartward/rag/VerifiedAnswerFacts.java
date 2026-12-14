package vn.edu.uth.smartward.rag;

import vn.edu.uth.smartward.rag.dto.LegalCitationDto;

import java.util.List;

/** Deterministic fact payload assembled after retrieval and citation verification. */
public record VerifiedAnswerFacts(
        String procedureName,
        String procedureCode,
        String documents,
        String fee,
        String processingTime,
        String receivingPlace,
        String legalBasis,
        List<String> sources
) {
    public VerifiedAnswerFacts {
        sources = sources == null ? List.of() : List.copyOf(sources);
    }

    public static VerifiedAnswerFacts from(List<LegalChunkMatch> chunks,
                                           List<LegalCitationDto> verifiedCitations,
                                           AdminProcedure procedure,
                                           RagQueryService.WardOfficeInfo ward,
                                           boolean wardVerified,
                                           String primaryProcedureCode) {
        List<LegalCitationDto> citations = verifiedCitations == null ? List.of() : verifiedCitations.stream()
                .filter(v -> primaryProcedureCode == null || primaryProcedureCode.isBlank()
                        || (v.getProcedureCode() != null && v.getProcedureCode().equalsIgnoreCase(primaryProcedureCode)))
                .toList();
        List<LegalChunkMatch> citedChunks = chunks == null ? List.of() : chunks.stream()
                .filter(c -> c != null && citations.stream().anyMatch(v -> v.getChunkCode() != null
                        && v.getChunkCode().equalsIgnoreCase(c.getChunkCode())))
                .toList();

        boolean publishedActiveRecord = procedure != null
                && "ACTIVE".equalsIgnoreCase(procedure.getStatus())
                && procedure.getCurrentVersionId() != null;
        String procedureName = first(citations.stream().map(LegalCitationDto::getProcedureName).toList());
        if (procedureName == null && publishedActiveRecord) procedureName = verifiedValue(procedure.getProcedureName());
        String procedureCode = first(citations.stream().map(LegalCitationDto::getProcedureCode).toList());
        if (procedureCode == null && publishedActiveRecord) procedureCode = verifiedValue(procedure.getProcedureCode());

        String documents = citedChunks.stream()
                .filter(c -> "CONDITIONS".equalsIgnoreCase(c.getChunkType()) || contains(c.getTitle(), "hồ sơ"))
                .map(c -> clean(c.getContent()))
                .filter(s -> s != null)
                .distinct()
                .reduce((a, b) -> a + "\n" + b)
                .orElse("chưa xác minh");

        String legalBasis = citations.stream()
                .map(LegalCitationDto::getLegalReference)
                .map(VerifiedAnswerFacts::verifiedValue)
                .filter(s -> s != null)
                .distinct()
                .reduce((a, b) -> a + "; " + b)
                .orElse("chưa xác minh");

        String fee = publishedActiveRecord ? feeValue(procedure.getFee()) : null;
        String processingTime = publishedActiveRecord ? verifiedValue(procedure.getProcessingTime()) : null;

        String receivingPlace = !wardVerified || ward == null || blank(ward.wardName()) || blank(ward.officeAddress())
                ? "chưa xác minh"
                : ward.wardName().trim() + " — " + ward.officeAddress().trim();

        List<String> sources = citations.stream()
                .map(LegalCitationDto::getTitle)
                .filter(s -> !blank(s))
                .distinct()
                .toList();
        return new VerifiedAnswerFacts(orUnknown(procedureName), orUnknown(procedureCode), orUnknown(documents),
                orUnknown(fee), orUnknown(processingTime), receivingPlace,
                orUnknown(legalBasis), sources);
    }

    public String toCitizenBlock() {
        return toCitizenBlock(null);
    }

    public String toCitizenBlock(String question) {
        String query = question == null ? "" : question.toLowerCase(java.util.Locale.ROOT);
        String priority = query.contains("phí") ? "Lệ phí"
                : query.contains("bao lâu") || query.contains("thời hạn") ? "Thời hạn giải quyết"
                : query.contains("nộp ở đâu") ? "Nơi tiếp nhận" : null;
        var fields = new java.util.LinkedHashMap<String, String>();
        fields.put("Thủ tục", procedureName + ("chưa xác minh".equals(procedureCode) ? "" : " (" + procedureCode + ")"));
        fields.put("Thành phần hồ sơ", documents);
        fields.put("Lệ phí", fee);
        fields.put("Thời hạn giải quyết", processingTime);
        fields.put("Nơi tiếp nhận", receivingPlace);
        fields.put("Căn cứ", legalBasis);
        fields.put("Nguồn", sources.isEmpty() ? "chưa xác minh" : String.join("; ", sources));
        var block = new StringBuilder();
        if (priority != null) block.append(priority).append(": ").append(fields.remove(priority)).append("\n\n");
        block.append("Thông tin đã đối chiếu:");
        fields.forEach((label, value) -> block.append("\n• ").append(label).append(": ").append(value));
        return block.toString();
    }

    public String toPromptBlock() {
        return "Thủ tục: " + procedureName + "\nMã thủ tục: " + procedureCode
                + "\nGiấy tờ: " + documents + "\nLệ phí: " + fee
                + "\nThời hạn: " + processingTime + "\nNơi nộp: " + receivingPlace
                + "\nCăn cứ: " + legalBasis;
    }

    private static String first(List<String> values) {
        return values == null ? null : values.stream().map(VerifiedAnswerFacts::verifiedValue)
                .filter(s -> s != null).findFirst().orElse(null);
    }

    private static String clean(String value) {
        return blank(value) ? null : value.trim();
    }

    private static String feeValue(String value) {
        if (blank(value)) return null;
        if (value.stripLeading().toLowerCase(java.util.Locale.ROOT).startsWith("miễn lệ phí.")) {
            return value.trim();
        }
        return verifiedValue(value);
    }

    private static String verifiedValue(String value) {
        if (blank(value)) return null;
        String normalized = value.trim();
        String lower = normalized.toLowerCase(java.util.Locale.ROOT);
        if (lower.contains("theo quy định") || lower.contains("chưa xác minh")
                || lower.equals("n/a") || lower.equals("null")) return null;
        return normalized;
    }

    private static String orUnknown(String value) { return value == null ? "chưa xác minh" : value; }
    private static boolean blank(String value) { return value == null || value.isBlank(); }
    private static boolean contains(String value, String query) {
        return value != null && value.toLowerCase(java.util.Locale.ROOT).contains(query);
    }
}
