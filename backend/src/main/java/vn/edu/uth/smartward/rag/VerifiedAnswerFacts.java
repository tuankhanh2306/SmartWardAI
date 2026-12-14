package vn.edu.uth.smartward.rag;

import vn.edu.uth.smartward.rag.dto.ChatDisplayContract.VerifiedFieldFactDto;
import vn.edu.uth.smartward.rag.dto.LegalCitationDto;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Deterministic fact payload assembled after retrieval and citation verification.
 * Enforces field-level evidence: a field is marked verified only with an explicit active DB field
 * or a chunk of matching procedureCode and matching field type/scope.
 */
public record VerifiedAnswerFacts(
        String procedureName,
        String procedureCode,
        String documents,
        String fee,
        String processingTime,
        String receivingPlace,
        String legalBasis,
        List<String> sources,
        Map<String, FieldFact> fieldFacts
) {
    public record FieldFact(
            String value,
            String sourceCode,
            String sourceTitle,
            boolean verified,
            String procedureCode,
            String wardScope,
            List<String> sourceCodes
    ) {
        public FieldFact {
            sourceCodes = sourceCodes == null ? List.of() : List.copyOf(sourceCodes);
        }

        public FieldFact(
                String value,
                String sourceCode,
                String sourceTitle,
                boolean verified,
                String procedureCode,
                String wardScope
        ) {
            this(
                    value,
                    sourceCode,
                    sourceTitle,
                    verified,
                    procedureCode,
                    wardScope,
                    sourceCode == null || sourceCode.isBlank() ? List.of() : List.of(sourceCode)
            );
        }

        public VerifiedFieldFactDto toDto() {
            return VerifiedFieldFactDto.builder()
                    .value(value)
                    .sourceCode(sourceCode)
                    .sourceTitle(sourceTitle)
                    .verified(verified)
                    .procedureCode(procedureCode)
                    .wardScope(wardScope)
                    .sourceCodes(sourceCodes)
                    .build();
        }
    }

    public VerifiedAnswerFacts(
            String procedureName,
            String procedureCode,
            String documents,
            String fee,
            String processingTime,
            String receivingPlace,
            String legalBasis,
            List<String> sources
    ) {
        this(procedureName, procedureCode, documents, fee, processingTime, receivingPlace, legalBasis, sources, Map.of());
    }

    public VerifiedAnswerFacts {
        sources = sources == null ? List.of() : List.copyOf(sources);
        fieldFacts = fieldFacts == null ? Map.of() : Map.copyOf(fieldFacts);
    }

    public static VerifiedAnswerFacts from(List<LegalChunkMatch> chunks,
                                           List<LegalCitationDto> verifiedCitations,
                                           AdminProcedure procedure,
                                           RagQueryService.WardOfficeInfo ward,
                                           boolean wardVerified,
                                           String primaryProcedureCode) {
        String normalizedPrimary = normalizeCode(primaryProcedureCode);
        List<LegalCitationDto> citations = verifiedCitations == null ? List.of() : verifiedCitations.stream()
                .filter(v -> v != null && (normalizedPrimary == null
                        || normalizedPrimary.equalsIgnoreCase(normalizeCode(v.getProcedureCode()))))
                .toList();

        // Pre-filtered chunks for this exact procedure (not limited only to citation-matched subset for DOCUMENTS coverage)
        List<LegalChunkMatch> procedureChunks = chunks == null ? List.of() : chunks.stream()
                .filter(c -> c != null && (normalizedPrimary == null
                        || normalizedPrimary.equalsIgnoreCase(normalizeCode(c.getProcedureCode()))))
                .toList();

        boolean publishedActiveRecord = procedure != null
                && "ACTIVE".equalsIgnoreCase(procedure.getStatus())
                && procedure.getCurrentVersionId() != null
                && (normalizedPrimary == null || normalizedPrimary.equalsIgnoreCase(normalizeCode(procedure.getProcedureCode())));

        String procName = first(citations.stream().map(LegalCitationDto::getProcedureName).toList());
        if (procName == null && publishedActiveRecord) procName = verifiedValue(procedure.getProcedureName());
        String procCode = normalizedPrimary != null ? normalizedPrimary : first(citations.stream().map(LegalCitationDto::getProcedureCode).toList());
        if (procCode == null && publishedActiveRecord) procCode = verifiedValue(procedure.getProcedureCode());

        String dbVersionSource = publishedActiveRecord && procCode != null
                ? procCode + ":v" + procedure.getCurrentVersionId()
                : null;
        String wardCode = (wardVerified && ward != null && !blank(ward.wardCode())) ? ward.wardCode().trim() : null;
        if (procCode == null) {
            FieldFact missingDoc = unverifiedFact(null);
            FieldFact missingFee = unverifiedFact(null);
            FieldFact missingTime = unverifiedFact(null);
            FieldFact missingLoc = unverifiedFact(null);
            Map<String, FieldFact> emptyMap = new LinkedHashMap<>();
            emptyMap.put("FEE", missingFee);
            emptyMap.put("TIME", missingTime);
            emptyMap.put("DOCUMENTS", missingDoc);
            emptyMap.put("LOCATION", missingLoc);
            return new VerifiedAnswerFacts("chưa xác minh", "chưa xác minh", "chưa xác minh", "chưa xác minh",
                    "chưa xác minh", "chưa xác minh", "chưa xác minh", List.of(), emptyMap);
        }

        // 1. DOCUMENTS: scan ALL pre-filtered procedureChunks and track ALL contributing chunkCodes
        List<LegalChunkMatch> docChunks = procedureChunks.stream()
                .filter(c -> !blank(c.getChunkCode()) && isDocumentChunk(c) && clean(c.getContent()) != null)
                .toList();
        var seenDocTexts = new java.util.LinkedHashSet<String>();
        var contributingDocChunks = new java.util.ArrayList<LegalChunkMatch>();
        for (LegalChunkMatch dc : docChunks) {
            String normalizedDoc = clean(dc.getContent());
            if (normalizedDoc != null && seenDocTexts.add(normalizedDoc.toLowerCase(Locale.ROOT))) {
                contributingDocChunks.add(dc);
            }
        }
        FieldFact docFact;
        if (!contributingDocChunks.isEmpty()) {
            String documentsValue = contributingDocChunks.stream()
                    .map(c -> clean(c.getContent()))
                    .reduce((a, b) -> a + "\n" + b)
                    .orElse("chưa xác minh");
            List<String> docSourceCodes = contributingDocChunks.stream()
                    .map(c -> c.getChunkCode().trim())
                    .distinct()
                    .toList();
            String joinedCodes = String.join("; ", docSourceCodes);
            String joinedTitles = contributingDocChunks.stream()
                    .map(c -> firstNonBlank(c.getTitle(), c.getLegalReference(), "Thành phần hồ sơ"))
                    .distinct()
                    .reduce((a, b) -> a + "; " + b)
                    .orElse("Thành phần hồ sơ");
            docFact = new FieldFact(documentsValue, joinedCodes, joinedTitles, true, procCode, wardCode, docSourceCodes);
        } else {
            docFact = unverifiedFact(procCode);
        }

        // 2. FEE: verified ONLY from published active AdminProcedure record or explicit FEE clause in chunk
        String dbFee = publishedActiveRecord ? feeValue(procedure.getFee()) : null;
        FieldFact feeFact;
        if (dbFee != null && dbVersionSource != null) {
            feeFact = new FieldFact(dbFee, dbVersionSource, "Danh mục TTHC đã công bố (" + procCode + ")", true, procCode, wardCode);
        } else {
            LegalChunkMatch feeChunk = findChunkByType(procedureChunks, "FEE", "FEE_TIME", "FEE_AND_TIME");
            String rawChunkFee = feeChunk != null ? verifiedValue(feeChunk.getContent()) : null;
            String chunkFee = extractFeeClause(rawChunkFee, feeChunk != null ? feeChunk.getChunkType() : null);
            if (feeChunk != null && !blank(feeChunk.getChunkCode()) && chunkFee != null) {
                feeFact = new FieldFact(chunkFee, feeChunk.getChunkCode().trim(),
                        firstNonBlank(feeChunk.getTitle(), feeChunk.getLegalReference(), "Lệ phí"),
                        true, procCode, wardCode);
            } else {
                feeFact = unverifiedFact(procCode);
            }
        }

        // 3. PROCESSING TIME: verified ONLY from published active AdminProcedure record or explicit TIME/SLA clause in chunk
        String dbTime = publishedActiveRecord ? verifiedValue(procedure.getProcessingTime()) : null;
        FieldFact timeFact;
        if (dbTime != null && dbVersionSource != null) {
            timeFact = new FieldFact(dbTime, dbVersionSource, "Danh mục TTHC đã công bố (" + procCode + ")", true, procCode, wardCode);
        } else {
            LegalChunkMatch timeChunk = findChunkByType(procedureChunks, "TIME", "SLA", "PROCESSING_TIME", "FEE_TIME", "FEE_AND_TIME");
            String rawChunkTime = timeChunk != null ? verifiedValue(timeChunk.getContent()) : null;
            String chunkTime = extractTimeClause(rawChunkTime, timeChunk != null ? timeChunk.getChunkType() : null);
            if (timeChunk != null && !blank(timeChunk.getChunkCode()) && chunkTime != null) {
                timeFact = new FieldFact(chunkTime, timeChunk.getChunkCode().trim(),
                        firstNonBlank(timeChunk.getTitle(), timeChunk.getLegalReference(), "Thời hạn giải quyết"),
                        true, procCode, wardCode);
            } else {
                timeFact = unverifiedFact(procCode);
            }
        }

        // 4. RECEIVING PLACE: NEVER infer UBND from wardCode alone! Check procedure.agency / LOCATION chunk.
        FieldFact locationFact = resolveReceivingPlaceFact(publishedActiveRecord ? procedure.getAgency() : null,
                dbVersionSource, procedureChunks, ward, wardVerified, wardCode, procCode);

        String legalBasis = citations.stream()
                .map(LegalCitationDto::getLegalReference)
                .map(VerifiedAnswerFacts::verifiedValue)
                .filter(s -> s != null)
                .distinct()
                .reduce((a, b) -> a + "; " + b)
                .orElse("chưa xác minh");

        List<String> sources = citations.stream()
                .map(LegalCitationDto::getTitle)
                .filter(s -> !blank(s))
                .distinct()
                .toList();

        Map<String, FieldFact> factMap = new LinkedHashMap<>();
        factMap.put("FEE", feeFact);
        factMap.put("TIME", timeFact);
        factMap.put("DOCUMENTS", docFact);
        factMap.put("LOCATION", locationFact);

        return new VerifiedAnswerFacts(
                orUnknown(procName),
                orUnknown(procCode),
                docFact.value(),
                feeFact.value(),
                timeFact.value(),
                locationFact.value(),
                orUnknown(legalBasis),
                sources,
                factMap
        );
    }

    private static FieldFact resolveReceivingPlaceFact(String agencyRaw,
                                                       String dbVersionSource,
                                                       List<LegalChunkMatch> procedureChunks,
                                                       RagQueryService.WardOfficeInfo ward,
                                                       boolean wardVerified,
                                                       String wardCode,
                                                       String procCode) {
        String agency = verifiedValue(agencyRaw);
        LegalChunkMatch locChunk = findChunkByType(procedureChunks, "LOCATION", "RECEIVING_AGENCY");
        if (locChunk == null) {
            locChunk = findChunkByType(procedureChunks, "AGENCY", "AUTHORITY");
        }
        String chunkTypeUpper = locChunk != null && locChunk.getChunkType() != null
                ? locChunk.getChunkType().trim().toUpperCase(Locale.ROOT)
                : "";
        String sourceCode = dbVersionSource != null
                ? dbVersionSource
                : (locChunk != null && !blank(locChunk.getChunkCode()) ? locChunk.getChunkCode().trim() : null);
        String sourceTitle = dbVersionSource != null
                ? "Cơ quan thực hiện TTHC đã công bố (" + procCode + ")"
                : (locChunk != null ? firstNonBlank(locChunk.getTitle(), locChunk.getLegalReference(), "Cơ quan tiếp nhận") : null);

        String effectiveAgency = agency != null ? agency : (locChunk != null ? verifiedValue(locChunk.getContent()) : null);
        if (effectiveAgency == null || sourceCode == null) {
            return unverifiedFact(procCode);
        }

        String lowerAgency = effectiveAgency.toLowerCase(Locale.ROOT);
        // Separate deciding AUTHORITY from actual receiving/submission LOCATION when only an AUTHORITY chunk exists
        boolean explicitlyStatesReceiving = lowerAgency.contains("tiếp nhận")
                || lowerAgency.contains("nộp")
                || lowerAgency.contains("một cửa")
                || lowerAgency.contains("ttpvhcc")
                || lowerAgency.contains("trung tâm phục vụ")
                || lowerAgency.contains("cổng dvc")
                || lowerAgency.contains("công an")
                || lowerAgency.contains("văn phòng đăng ký đất đai")
                || lowerAgency.contains("vpđkđđ");
        if (agency == null && "AUTHORITY".equals(chunkTypeUpper) && !explicitlyStatesReceiving) {
            return unverifiedFact(procCode);
        }
        boolean isExternalAuthority = (lowerAgency.contains("công an")
                || lowerAgency.contains("bộ ngoại giao")
                || lowerAgency.contains("văn phòng đăng ký đất đai")
                || lowerAgency.contains("vpđkđđ"))
                && !lowerAgency.contains("ubnd")
                && !lowerAgency.contains("trung tâm phục vụ hành chính công")
                && !lowerAgency.contains("bộ phận một cửa");

        if (isExternalAuthority) {
            return new FieldFact(effectiveAgency, sourceCode, sourceTitle, true, procCode, null);
        }

        boolean isCommuneUbndOrOneStop = lowerAgency.contains("ubnd")
                || lowerAgency.contains("ủy ban nhân dân")
                || lowerAgency.contains("trung tâm phục vụ hành chính công")
                || lowerAgency.contains("bộ phận một cửa")
                || lowerAgency.contains("cấp xã");

        if (isCommuneUbndOrOneStop) {
            if (wardVerified && ward != null && !blank(ward.wardName()) && !blank(ward.officeAddress())) {
                String value = ward.wardName().trim() + " — " + ward.officeAddress().trim()
                        + " (" + effectiveAgency + ")";
                return new FieldFact(value, sourceCode, sourceTitle, true, procCode, wardCode);
            }
            return new FieldFact(effectiveAgency, sourceCode, sourceTitle, true, procCode, null);
        }

        return new FieldFact(effectiveAgency, sourceCode, sourceTitle, true, procCode, null);
    }

    public Map<String, VerifiedFieldFactDto> toVerifiedFieldFactsMap() {
        Map<String, VerifiedFieldFactDto> dtoMap = new LinkedHashMap<>();
        fieldFacts.forEach((k, v) -> dtoMap.put(k, v.toDto()));
        return dtoMap;
    }

    public String toCitizenBlock() {
        return toCitizenBlock(null);
    }

    public String toCitizenBlock(String question) {
        String query = question == null ? "" : question.toLowerCase(Locale.ROOT);
        String priority = query.contains("phí") ? "Lệ phí"
                : query.contains("bao lâu") || query.contains("thời hạn") ? "Thời hạn giải quyết"
                : query.contains("hồ sơ") || query.contains("giấy tờ") || query.contains("thành phần") || query.contains("chuẩn bị") ? "Thành phần hồ sơ"
                : query.contains("nộp ở đâu") || query.contains("tiếp nhận") ? "Nơi tiếp nhận" : null;
        var fields = new LinkedHashMap<String, String>();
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

    private static boolean isDocumentChunk(LegalChunkMatch c) {
        if (c == null) return false;
        String ct = c.getChunkType() != null ? c.getChunkType().trim().toUpperCase(Locale.ROOT) : "";
        if (ct.equals("REQUIRED_DOCUMENTS") || ct.equals("DOCUMENTS") || ct.equals("COMPONENTS") || ct.equals("CONDITIONS")) {
            return true;
        }
        return contains(c.getTitle(), "thành phần hồ sơ") || contains(c.getTitle(), "giấy tờ");
    }

    private static LegalChunkMatch findChunkByType(List<LegalChunkMatch> chunks, String... types) {
        if (chunks == null) return null;
        for (LegalChunkMatch c : chunks) {
            if (c == null || blank(c.getChunkType())) continue;
            String ct = c.getChunkType().trim().toUpperCase(Locale.ROOT);
            for (String expected : types) {
                if (expected.equals(ct)) return c;
            }
        }
        return null;
    }

    private static String extractFeeClause(String rawContent, String chunkType) {
        if (rawContent == null) return null;
        String ct = chunkType == null ? "" : chunkType.trim().toUpperCase(Locale.ROOT);
        boolean combined = "FEE_TIME".equals(ct) || "FEE_AND_TIME".equals(ct)
                || rawContent.toLowerCase(Locale.ROOT).contains("thời hạn");
        if (!combined) {
            return rawContent;
        }
        List<String> feeSegments = new java.util.ArrayList<>();
        for (String line : rawContent.split("\\r?\\n|(?<=\\.)\\s+|(?<=;)\\s+")) {
            String trimmed = line.trim();
            if (trimmed.isEmpty()) continue;
            String lower = trimmed.toLowerCase(Locale.ROOT);
            boolean hasFee = lower.contains("lệ phí") || lower.contains("phí:") || lower.contains("miễn lệ phí")
                    || lower.contains("miễn phí") || lower.contains("đồng") || lower.contains("vnđ") || lower.contains("0đ");
            boolean isPureTime = (lower.contains("thời hạn") || lower.contains("thời gian giải quyết")) && !hasFee;
            if (hasFee && !isPureTime) {
                String cleaned = trimmed.replaceAll("(?i)^(?:[-•*]\\s*)?(?:lệ phí|mức thu(?:\\s+lệ\\s+phí)?|phí)\\s*:\\s*", "").trim();
                if (!cleaned.isEmpty()) {
                    feeSegments.add(cleaned);
                }
            }
        }
        return feeSegments.isEmpty() ? null : verifiedValue(String.join("; ", feeSegments));
    }

    private static String extractTimeClause(String rawContent, String chunkType) {
        if (rawContent == null) return null;
        String ct = chunkType == null ? "" : chunkType.trim().toUpperCase(Locale.ROOT);
        boolean combined = "FEE_TIME".equals(ct) || "FEE_AND_TIME".equals(ct)
                || rawContent.toLowerCase(Locale.ROOT).contains("lệ phí");
        if (!combined) {
            return rawContent;
        }
        List<String> timeSegments = new java.util.ArrayList<>();
        for (String line : rawContent.split("\\r?\\n|(?<=\\.)\\s+|(?<=;)\\s+")) {
            String trimmed = line.trim();
            if (trimmed.isEmpty()) continue;
            String lower = trimmed.toLowerCase(Locale.ROOT);
            boolean hasTime = lower.contains("thời hạn") || lower.contains("thời gian") || lower.contains("ngày làm việc")
                    || lower.contains("trong ngày") || lower.contains("ngày kể từ") || lower.contains("giờ làm việc")
                    || lower.contains("xác minh");
            boolean isPureFee = (lower.contains("lệ phí") || lower.contains("miễn lệ phí") || lower.contains("đồng") || lower.contains("vnđ")) && !hasTime;
            if (hasTime && !isPureFee) {
                String cleaned = trimmed.replaceAll("(?i)^(?:[-•*]\\s*)?(?:thời hạn(?:\\s+giải quyết)?|thời gian(?:\\s+giải quyết)?)\\s*:\\s*", "").trim();
                if (!cleaned.isEmpty()) {
                    timeSegments.add(cleaned);
                }
            }
        }
        return timeSegments.isEmpty() ? null : verifiedValue(String.join("; ", timeSegments));
    }

    private static FieldFact unverifiedFact(String procCode) {
        return new FieldFact("chưa xác minh", null, null, false, procCode, null);
    }

    private static String normalizeCode(String code) {
        return blank(code) ? null : code.trim().toUpperCase(Locale.ROOT);
    }

    private static String first(List<String> values) {
        return values == null ? null : values.stream().map(VerifiedAnswerFacts::verifiedValue)
                .filter(s -> s != null).findFirst().orElse(null);
    }

    private static String firstNonBlank(String... values) {
        if (values == null) return null;
        for (String v : values) {
            if (!blank(v)) return v.trim();
        }
        return null;
    }

    private static String clean(String value) {
        return blank(value) ? null : value.trim();
    }

    private static String feeValue(String value) {
        if (blank(value)) return null;
        if (value.stripLeading().toLowerCase(Locale.ROOT).startsWith("miễn lệ phí.")) {
            return value.trim();
        }
        return verifiedValue(value);
    }

    private static String verifiedValue(String value) {
        if (blank(value)) return null;
        String normalized = value.trim();
        String lower = normalized.toLowerCase(Locale.ROOT);
        if (lower.contains("theo quy định") || lower.contains("chưa xác minh")
                || lower.equals("n/a") || lower.equals("null")) return null;
        return normalized;
    }

    private static String orUnknown(String value) { return value == null ? "chưa xác minh" : value; }
    private static boolean blank(String value) { return value == null || value.isBlank(); }
    private static boolean contains(String value, String query) {
        return value != null && value.toLowerCase(Locale.ROOT).contains(query);
    }
}
