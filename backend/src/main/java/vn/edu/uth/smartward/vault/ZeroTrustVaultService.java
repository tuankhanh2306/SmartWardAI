package vn.edu.uth.smartward.vault;

import io.minio.BucketExistsArgs;
import io.minio.GetObjectArgs;
import io.minio.MakeBucketArgs;
import io.minio.MinioClient;
import io.minio.PutObjectArgs;
import io.minio.RemoveObjectArgs;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import vn.edu.uth.smartward.common.BusinessException;
import vn.edu.uth.smartward.common.ErrorCode;
import vn.edu.uth.smartward.dossier.CitizenDossierRepository;
import vn.edu.uth.smartward.security.OfficerAuthService;
import vn.edu.uth.smartward.security.OfficerDeskAuthorization;
import vn.edu.uth.smartward.vault.dto.VaultUploadResponse;

import javax.crypto.Cipher;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/**
 * Zero-Trust Document Vault Service applying technical safeguards under applicable personal data protection laws:
 * 1. Semi-transparent dynamic watermarking via Java2D
 * 2. Authenticated symmetric encryption using AES/GCM/NoPadding (256-bit key)
 * 3. Encrypted object storage on MinIO
 * 4. Ephemeral One-Time Access Token on Redis (24-hour TTL), consumed ONLY after download & decryption succeed
 */
@Slf4j
@Service
public class ZeroTrustVaultService {

    private final MinioClient minioClient;
    private final ImageWatermarkService watermarkService;
    private final StringRedisTemplate stringRedisTemplate;
    private final VaultDocumentRepository documentRepository;
    private final CitizenDossierRepository citizenDossierRepository;

    @Autowired
    public ZeroTrustVaultService(MinioClient minioClient,
                                 ImageWatermarkService watermarkService,
                                 StringRedisTemplate stringRedisTemplate,
                                 VaultDocumentRepository documentRepository,
                                 @Autowired(required = false) CitizenDossierRepository citizenDossierRepository) {
        this.minioClient = minioClient;
        this.watermarkService = watermarkService;
        this.stringRedisTemplate = stringRedisTemplate;
        this.documentRepository = documentRepository;
        this.citizenDossierRepository = citizenDossierRepository;
    }

    public ZeroTrustVaultService(MinioClient minioClient,
                                 ImageWatermarkService watermarkService,
                                 StringRedisTemplate stringRedisTemplate,
                                 VaultDocumentRepository documentRepository) {
        this(minioClient, watermarkService, stringRedisTemplate, documentRepository, null);
    }

    @Value("${smartward.vault.bucket-name:smartward-vault}")
    private String bucketName;

    @Value("${smartward.vault.token-ttl-hours:24}")
    private int tokenTtlHours;

    @Value("${smartward.vault.encryption-key:}")
    private String rawEncryptionKey;

    @Value("${smartward.vault.active-key-id:v1}")
    private String activeKeyId = "v1";

    @Value("${smartward.vault.previous-keys:}")
    private String previousKeysSpec = "";

    @Value("${smartward.vault.fail-closed:true}")
    private boolean failClosed = true;

    private static final String REDIS_TOKEN_PREFIX = "smartward:vault:token:";
    private static final String REDIS_LOCK_PREFIX = "smartward:vault:lock:";
    private static final Duration VIEW_LOCK_TTL = Duration.ofSeconds(5);
    private static final String ALGORITHM = "AES/GCM/NoPadding";
    private static final int GCM_TAG_LENGTH_BITS = 128;
    private static final int GCM_IV_LENGTH_BYTES = 12;
    private static final byte[] ENVELOPE_MAGIC = new byte[]{'S', 'W', 'V', '1'};
    private static final int MAX_KEY_ID_BYTES = 64;
    public static final long MAX_UPLOAD_SIZE_BYTES = 5L * 1024 * 1024; // 5 MB hard cap

    /**
     * Watermarks, encrypts, and stores uploaded document into MinIO, returning a single-use token.
     */
    @Transactional
    public VaultUploadResponse storeDocument(MultipartFile file, String documentType) {
        if (file == null || file.isEmpty()) {
            throw new BusinessException(ErrorCode.INVALID_REQUEST, "Tệp tài liệu tải lên không được để trống.");
        }
        if (file.getSize() > MAX_UPLOAD_SIZE_BYTES) {
            throw new BusinessException(ErrorCode.PAYLOAD_TOO_LARGE,
                    "Kích thước tệp vượt quá giới hạn tối đa 5 MB.");
        }

        try {
            byte[] originalBytes = file.getBytes();
            if (originalBytes.length > MAX_UPLOAD_SIZE_BYTES) {
                throw new BusinessException(ErrorCode.PAYLOAD_TOO_LARGE,
                        "Kích thước tệp vượt quá giới hạn tối đa 5 MB.");
            }
            validateMagicBytes(originalBytes);
            return storeDocumentBytes(originalBytes, file.getOriginalFilename(), documentType);
        } catch (BusinessException be) {
            throw be;
        } catch (Exception e) {
            log.error("Failed to store document in Vault: {}", e.getMessage(), e);
            throw new BusinessException(ErrorCode.INTERNAL_SERVER_ERROR, "Không thể lưu trữ tài liệu an toàn: " + e.getMessage());
        }
    }

    /**
     * Validates magic bytes for PNG, JPEG, and PDF documents (6.5).
     */
    public static void validateMagicBytes(byte[] bytes) {
        if (bytes == null || bytes.length < 4) {
            throw new BusinessException(ErrorCode.VALIDATION_FAILED, "Tệp tài liệu không hợp lệ hoặc kích thước quá nhỏ.");
        }
        // PNG: 89 50 4E 47
        boolean isPng = (bytes[0] == (byte) 0x89 && bytes[1] == (byte) 0x50 && bytes[2] == (byte) 0x4E && bytes[3] == (byte) 0x47);
        // JPEG: FF D8 FF
        boolean isJpeg = (bytes[0] == (byte) 0xFF && bytes[1] == (byte) 0xD8 && bytes[2] == (byte) 0xFF);
        // PDF: 25 50 44 46 (%PDF)
        boolean isPdf = (bytes[0] == (byte) 0x25 && bytes[1] == (byte) 0x50 && bytes[2] == (byte) 0x44 && bytes[3] == (byte) 0x46);

        if (!isPng && !isJpeg && !isPdf) {
            throw new BusinessException(ErrorCode.VALIDATION_FAILED,
                    "Định dạng tệp không được hỗ trợ. Hệ thống chỉ tiếp nhận tệp ảnh hợp lệ (PNG, JPEG) hoặc tài liệu PDF.");
        }
    }

    /**
     * Core processing from raw bytes: Validate Magic Bytes -> Watermark -> AES-GCM Encrypt -> MinIO Upload -> Redis Token.
     */
    @Transactional
    public VaultUploadResponse storeDocumentBytes(byte[] rawBytes, String originalFilename, String documentType) {
        if (rawBytes != null && rawBytes.length >= 4) {
            validateMagicBytes(rawBytes);
        }

        String docCode = generateDocumentCode();
        String oneTimeToken = "OTT_" + UUID.randomUUID();
        OffsetDateTime expiresAt = OffsetDateTime.now().plusHours(tokenTtlHours);

        // 1. Apply Dynamic Watermark
        byte[] watermarkedBytes = watermarkService.applyWatermark(rawBytes);

        // 2. Encrypt with AES-256-GCM
        byte[] encryptedBytes = encryptAesGcm(watermarkedBytes);

        // 3. Upload Ciphertext to MinIO
        String objectName = "encrypted/" + docCode + ".enc";
        uploadToMinio(objectName, encryptedBytes);

        // 4. Save Ephemeral Token into Redis with atomic TTL (24 hours) - FAIL CLOSED
        String redisKey = REDIS_TOKEN_PREFIX + oneTimeToken;
        try {
            stringRedisTemplate.opsForValue().set(redisKey, docCode, Duration.ofHours(tokenTtlHours));
            log.info("Stored one-time vault token in Redis for docCode={}, TTL={}h", docCode, tokenTtlHours);
        } catch (Exception e) {
            if (failClosed) {
                log.error("Redis unavailable while issuing one-time vault token (fail-closed): {}", e.getMessage());
                removeFromMinioBestEffort(objectName);
                throw new BusinessException(ErrorCode.STORAGE_UNAVAILABLE,
                        "Không thể khởi tạo mã truy cập một lần trên Redis. Từ chối lưu trữ để đảm bảo an toàn (Fail-Closed).");
            }
            log.warn("Redis unavailable to cache vault token (fail-open override active): {}", e.getMessage());
        }

        // 5. Persist Document Metadata in Database (store SHA-256 digest of token rather than plaintext token)
        VaultDocument document = VaultDocument.builder()
                .documentCode(docCode)
                .minioObjectPath(objectName)
                .encryptionAlgorithm(ALGORITHM)
                .watermarkContent("CHỈ DÙNG ĐỂ SƠ DUYỆT HỒ SƠ TẠI UBND")
                .oneTimeToken(sha256Hex(oneTimeToken))
                .isViewed(false)
                .expiresAt(expiresAt)
                .build();

        try {
            documentRepository.save(document);
        } catch (Exception e) {
            removeFromMinioBestEffort(objectName);
            try {
                stringRedisTemplate.delete(redisKey);
            } catch (Exception redisEx) {
                log.warn("Failed to rollback Redis token {} after DB error: {}", redisKey, redisEx.getMessage());
            }
            throw e;
        }
        log.info("Persisted VaultDocument [{}] with One-Time Token", docCode);

        return VaultUploadResponse.builder()
                .documentCode(docCode)
                .oneTimeToken(oneTimeToken)
                .viewUrl("/api/v1/vault/view/" + oneTimeToken)
                .expiresAt(expiresAt)
                .watermarkApplied(true)
                .encryptionAlgorithm("AES/GCM/NoPadding (256-bit)")
                .message("Tài liệu đã được đóng dấu watermark, mã hóa AES-256 và khởi tạo liên kết xem 1 lần duy nhất.")
                .build();
    }

    /**
     * Links uploaded Vault documents (identified by DOC_* or OTT_*) to the owning dossier and ward.
     * Existing bindings to another dossier are never overwritten.
     */
    @Transactional
    public void bindDocumentsToDossier(Collection<String> vaultRefs, String dossierCode, String wardCode) {
        if (vaultRefs == null || vaultRefs.isEmpty()
                || dossierCode == null || dossierCode.isBlank()
                || wardCode == null || wardCode.isBlank()) {
            return;
        }
        String cleanDossierCode = dossierCode.trim();
        String cleanWardCode = wardCode.trim();
        for (String rawRef : vaultRefs) {
            if (rawRef == null || rawRef.isBlank()) {
                continue;
            }
            String ref = rawRef.trim();
            Optional<VaultDocument> docOpt = ref.startsWith("DOC_")
                    ? documentRepository.findByDocumentCode(ref)
                    : documentRepository.findByOneTimeToken(sha256Hex(ref));
            if (docOpt.isEmpty() && !ref.startsWith("DOC_") && stringRedisTemplate != null) {
                try {
                    String mappedCode = stringRedisTemplate.opsForValue().get(REDIS_TOKEN_PREFIX + ref);
                    if (mappedCode != null && !mappedCode.isBlank()) {
                        docOpt = documentRepository.findByDocumentCode(mappedCode.trim());
                    }
                } catch (Exception ex) {
                    log.debug("Unable to resolve vault ref from Redis during dossier binding: {}", ex.getMessage());
                }
            }
            if (docOpt.isEmpty()) {
                continue;
            }
            VaultDocument doc = docOpt.get();
            if (doc.getDossierCode() != null && !doc.getDossierCode().isBlank()
                    && !doc.getDossierCode().equalsIgnoreCase(cleanDossierCode)) {
                log.warn("Refusing to rebind vault document [{}] already owned by dossier [{}] to [{}]",
                        doc.getDocumentCode(), doc.getDossierCode(), cleanDossierCode);
                continue;
            }
            boolean changed = !cleanDossierCode.equals(doc.getDossierCode()) || !cleanWardCode.equals(doc.getWardCode());
            if (changed) {
                doc.setDossierCode(cleanDossierCode);
                doc.setWardCode(cleanWardCode);
                documentRepository.save(doc);
            }
        }
    }

    /**
     * Consumes One-Time Token safely with strict pre-consumption desk + ward authorization:
     * 1. Verify OfficerPrincipal belongs to TTPVHCC_DOSSIER or ALL_DESKS (401/403 before touching lock or token).
     * 2. Resolve document & verify linked dossier ward ownership (fail-closed if unlinked/ambiguous or wrong ward).
     * 3. Download & decrypt -> Mark viewed & Delete token ONLY AFTER SUCCESS.
     */
    @Transactional
    public byte[] consumeOneTimeDocument(String oneTimeToken, OfficerAuthService.OfficerPrincipal principal) {
        if (principal == null) {
            throw new BusinessException(ErrorCode.UNAUTHORIZED,
                    "Yêu cầu xác thực cán bộ Một cửa (TTPVHCC) để xem tài liệu hồ sơ.");
        }
        OfficerDeskAuthorization.requireDossierDesk(principal);
        return consumeOneTimeDocumentInternal(oneTimeToken, principal);
    }

    /**
     * Internal / unit-level token consumption entry point without officer scope check.
     */
    @Transactional
    public byte[] consumeOneTimeDocument(String oneTimeToken) {
        return consumeOneTimeDocumentInternal(oneTimeToken, null);
    }

    private byte[] consumeOneTimeDocumentInternal(String oneTimeToken, OfficerAuthService.OfficerPrincipal principal) {
        if (oneTimeToken == null || oneTimeToken.isBlank()) {
            throw new BusinessException(ErrorCode.INVALID_REQUEST, "Mã token truy cập không hợp lệ.");
        }

        String cleanToken = oneTimeToken.trim();
        String redisKey = REDIS_TOKEN_PREFIX + cleanToken;
        String lockKey = REDIS_LOCK_PREFIX + cleanToken;

        boolean lockAcquired = false;
        try {
            Boolean acquired = stringRedisTemplate.opsForValue().setIfAbsent(lockKey, "1", VIEW_LOCK_TTL);
            if (Boolean.FALSE.equals(acquired)) {
                log.warn("Concurrent one-time view rejected by Redis lock for token {}",
                        vn.edu.uth.smartward.common.FilenameUtils.maskToken(cleanToken));
                throw new BusinessException(ErrorCode.TOKEN_EXPIRED_OR_CONSUMED,
                        "Liên kết truy cập tài liệu đang được xử lý hoặc đã được sử dụng một lần.");
            }
            lockAcquired = Boolean.TRUE.equals(acquired);
        } catch (BusinessException be) {
            throw be;
        } catch (Exception e) {
            log.warn("Redis lock failure for vault token: {}", e.getMessage());
            if (failClosed) {
                throw new BusinessException(ErrorCode.STORAGE_UNAVAILABLE,
                        "Hệ thống kiểm soát token một lần (Redis) không khả dụng. Từ chối truy cập tài liệu (Fail-Closed).");
            }
        }

        try {
            // 1. Inspect Redis Token without prematurely destroying it
            String docCode = null;
            try {
                docCode = stringRedisTemplate.opsForValue().get(redisKey);
            } catch (Exception e) {
                log.warn("Redis read failure for vault token: {}", e.getMessage());
                if (failClosed) {
                    throw new BusinessException(ErrorCode.STORAGE_UNAVAILABLE,
                            "Hệ thống kiểm soát token một lần (Redis) không khả dụng. Từ chối truy cập tài liệu (Fail-Closed).");
                }
            }

            // If not in Redis, check DB record
            if (docCode == null || docCode.isBlank()) {
                Optional<VaultDocument> docOpt = documentRepository.findByOneTimeToken(sha256Hex(cleanToken));
                if (docOpt.isPresent()) {
                    VaultDocument doc = docOpt.get();
                    if (Boolean.TRUE.equals(doc.getIsViewed()) || doc.getExpiresAt().isBefore(OffsetDateTime.now())) {
                        log.warn("Access denied for token {}: already consumed or expired",
                                vn.edu.uth.smartward.common.FilenameUtils.maskToken(cleanToken));
                        throw new BusinessException(ErrorCode.TOKEN_EXPIRED_OR_CONSUMED,
                                "Liên kết truy cập tài liệu đã hết hạn hoặc đã được sử dụng một lần theo quy định bảo vệ dữ liệu cá nhân.");
                    }
                    docCode = doc.getDocumentCode();
                } else {
                    throw new BusinessException(ErrorCode.TOKEN_EXPIRED_OR_CONSUMED,
                            "Liên kết truy cập không tồn tại hoặc đã bị hủy.");
                }
            }

            // 2. Fetch Document record from Database and verify status
            VaultDocument document = documentRepository.findByDocumentCode(docCode)
                    .orElseThrow(() -> new BusinessException(ErrorCode.RESOURCE_NOT_FOUND, "Không tìm thấy hồ sơ tài liệu tương ứng."));

            if (Boolean.TRUE.equals(document.getIsViewed()) ||
                    (document.getExpiresAt() != null && document.getExpiresAt().isBefore(OffsetDateTime.now()))) {
                throw new BusinessException(ErrorCode.TOKEN_EXPIRED_OR_CONSUMED,
                        "Liên kết truy cập tài liệu đã được sử dụng một lần theo quy định bảo vệ dữ liệu cá nhân.");
            }

            // 3. Enforce dossier ward ownership BEFORE downloading or consuming the token
            if (principal != null) {
                verifyOfficerWardOwnership(document, cleanToken, principal);
            }

            // 4. Download Ciphertext from MinIO (failures here must NOT burn the token)
            byte[] encryptedBytes = downloadFromMinio(document.getMinioObjectPath());

            // 5. Decrypt AES-256-GCM Ciphertext (failures here must NOT burn the token)
            byte[] decryptedBytes = decryptAesGcm(encryptedBytes);

            // 6. SUCCESS: Atomically mark viewed and delete token from Redis ONLY after download + decrypt succeed
            int updatedRows = documentRepository.markAsViewedAtomically(docCode);
            if (updatedRows == 0) {
                throw new BusinessException(ErrorCode.TOKEN_EXPIRED_OR_CONSUMED,
                        "Liên kết truy cập tài liệu đã được sử dụng đồng thời bởi phiên khác.");
            }
            document.setIsViewed(true);

            try {
                stringRedisTemplate.delete(redisKey);
            } catch (Exception e) {
                log.warn("Failed to delete consumed token from Redis: {}", e.getMessage());
            }

            log.info("Successfully consumed one-time document [{}]. Token is now permanently dead.", docCode);
            return decryptedBytes;
        } finally {
            if (lockAcquired) {
                try {
                    stringRedisTemplate.delete(lockKey);
                } catch (Exception ex) {
                    log.warn("Failed to release vault lock: {}", ex.getMessage());
                }
            }
        }
    }

    public byte[] readDossierAttachment(String dossierCode, String reference, OfficerAuthService.OfficerPrincipal principal) {
        if (principal == null) {
            throw new BusinessException(ErrorCode.UNAUTHORIZED, "Vui lòng đăng nhập cán bộ.");
        }
        OfficerDeskAuthorization.requireDossierDesk(principal);
        if (reference == null || !reference.matches("(DOC_|OTT_)[A-Za-z0-9_-]{1,90}")) {
            throw new BusinessException(ErrorCode.INVALID_REQUEST, "Mã tài liệu không hợp lệ.");
        }
        Optional<VaultDocument> match = reference.startsWith("DOC_")
                ? documentRepository.findByDocumentCode(reference)
                : documentRepository.findByOneTimeToken(sha256Hex(reference));
        VaultDocument document = match.orElseThrow(() -> new BusinessException(
                ErrorCode.TOKEN_EXPIRED_OR_CONSUMED, "Tài liệu đã hết thời hạn lưu hoặc không còn trong kho."));
        if (!dossierCode.equals(document.getDossierCode()) || principal.wardCode() == null
                || !principal.wardCode().equalsIgnoreCase(document.getWardCode())) {
            throw new BusinessException(ErrorCode.FORBIDDEN, "Tài liệu không thuộc hồ sơ được phân công.");
        }
        if (document.getExpiresAt() == null || !document.getExpiresAt().isAfter(OffsetDateTime.now())) {
            throw new BusinessException(ErrorCode.TOKEN_EXPIRED_OR_CONSUMED, "Tài liệu đã hết thời hạn lưu.");
        }
        return decryptAesGcm(downloadFromMinio(document.getMinioObjectPath()));
    }

    private void verifyOfficerWardOwnership(VaultDocument document,
                                            String cleanToken,
                                            OfficerAuthService.OfficerPrincipal principal) {
        String ownerWardCode = document.getWardCode() != null ? document.getWardCode().trim() : "";
        if (ownerWardCode.isEmpty() && citizenDossierRepository != null) {
            List<String> linkedWards = citizenDossierRepository.findDistinctWardCodesByVaultRef(cleanToken, document.getDocumentCode());
            if (linkedWards != null && linkedWards.size() == 1 && linkedWards.get(0) != null) {
                ownerWardCode = linkedWards.get(0).trim();
            } else if (linkedWards != null && linkedWards.size() > 1) {
                throw new BusinessException(ErrorCode.FORBIDDEN,
                        "Tài liệu có liên kết địa bàn không rõ ràng. Từ chối truy cập để bảo vệ dữ liệu.");
            }
        }

        if (ownerWardCode.isEmpty()) {
            log.warn("Fail-closed Vault denial for docCode='{}': no linked dossier ward found for officer='{}'",
                    document.getDocumentCode(), principal.badgeId());
            throw new BusinessException(ErrorCode.FORBIDDEN,
                    "Không thể xác minh phạm vi địa bàn của tài liệu đính kèm trong hồ sơ. Từ chối truy cập để bảo vệ dữ liệu.");
        }

        String officerWard = principal.wardCode() != null ? principal.wardCode().trim() : "";
        if (officerWard.isEmpty() || !ownerWardCode.equalsIgnoreCase(officerWard)) {
            log.warn("SEC-09 Vault cross-ward denial: officer='{}' (ward='{}') attempted to view doc='{}' (ward='{}')",
                    principal.badgeId(), officerWard, document.getDocumentCode(), ownerWardCode);
            throw new BusinessException(ErrorCode.FORBIDDEN,
                    "Tài liệu thuộc hồ sơ của đơn vị khác (" + ownerWardCode + "). Cán bộ "
                            + principal.badgeId() + " không có quyền truy xuất.");
        }
    }

    /**
     * Encrypts plaintext bytes using AES/GCM/NoPadding (256-bit) with versioned key_id envelope header.
     * Output format (SWV1):
     *   [4-byte magic "SWV1"] + [1-byte key_id length] + [key_id UTF-8] + [12-byte IV] + [Ciphertext + 16-byte GCM Tag]
     * The envelope header is authenticated as AES-GCM AAD so key_id tampering invalidates the GCM tag.
     */
    public byte[] encryptAesGcm(byte[] plaintext) {
        try {
            String keyId = resolveActiveKeyId();
            byte[] keyIdBytes = keyId.getBytes(StandardCharsets.UTF_8);
            byte[] headerBytes = new byte[ENVELOPE_MAGIC.length + 1 + keyIdBytes.length];
            System.arraycopy(ENVELOPE_MAGIC, 0, headerBytes, 0, ENVELOPE_MAGIC.length);
            headerBytes[ENVELOPE_MAGIC.length] = (byte) keyIdBytes.length;
            System.arraycopy(keyIdBytes, 0, headerBytes, ENVELOPE_MAGIC.length + 1, keyIdBytes.length);

            byte[] iv = new byte[GCM_IV_LENGTH_BYTES];
            new SecureRandom().nextBytes(iv);

            SecretKey secretKey = getSecretKey();
            Cipher cipher = Cipher.getInstance(ALGORITHM);
            GCMParameterSpec spec = new GCMParameterSpec(GCM_TAG_LENGTH_BITS, iv);
            cipher.init(Cipher.ENCRYPT_MODE, secretKey, spec);
            cipher.updateAAD(headerBytes);

            byte[] cipherBytes = cipher.doFinal(plaintext);

            ByteBuffer byteBuffer = ByteBuffer.allocate(headerBytes.length + iv.length + cipherBytes.length);
            byteBuffer.put(headerBytes);
            byteBuffer.put(iv);
            byteBuffer.put(cipherBytes);
            return byteBuffer.array();

        } catch (BusinessException be) {
            throw be;
        } catch (Exception e) {
            log.error("AES-GCM encryption failed: {}", e.getMessage(), e);
            throw new BusinessException(ErrorCode.INTERNAL_SERVER_ERROR, "Lỗi mã hóa tài liệu bảo mật: " + e.getMessage());
        }
    }

    /**
     * Extracts the key_id embedded in an SWV1 encrypted payload header, if present.
     * Returns Optional.empty() for legacy headerless [IV][ciphertext] payloads.
     */
    public Optional<String> extractKeyId(byte[] payload) {
        if (!hasEnvelopeMagic(payload) || payload.length < ENVELOPE_MAGIC.length + 2) {
            return Optional.empty();
        }
        int keyIdLen = payload[ENVELOPE_MAGIC.length] & 0xFF;
        int headerLen = ENVELOPE_MAGIC.length + 1 + keyIdLen;
        if (keyIdLen == 0 || keyIdLen > MAX_KEY_ID_BYTES || payload.length < headerLen + GCM_IV_LENGTH_BYTES + 16) {
            return Optional.empty();
        }
        return Optional.of(new String(payload, ENVELOPE_MAGIC.length + 1, keyIdLen, StandardCharsets.UTF_8));
    }

    /**
     * Decrypts AES/GCM/NoPadding ciphertext supporting:
     * 1. Versioned SWV1 header payloads (routes decryption to exact key_id in active + rotated keyring)
     * 2. Legacy headerless payloads (backward-compatible decryption across active + rotated keyring)
     */
    public byte[] decryptAesGcm(byte[] payload) {
        try {
            if (payload == null || payload.length < GCM_IV_LENGTH_BYTES + 16) {
                throw new IllegalArgumentException("Invalid AES-GCM ciphertext payload.");
            }

            Map<String, SecretKey> keyring = resolveKeyring();

            if (hasEnvelopeMagic(payload)) {
                int keyIdLen = payload[ENVELOPE_MAGIC.length] & 0xFF;
                int headerLen = ENVELOPE_MAGIC.length + 1 + keyIdLen;
                if (keyIdLen == 0 || keyIdLen > MAX_KEY_ID_BYTES || payload.length < headerLen + GCM_IV_LENGTH_BYTES + 16) {
                    throw new IllegalArgumentException("Malformed SWV1 encryption envelope header.");
                }

                byte[] headerBytes = new byte[headerLen];
                System.arraycopy(payload, 0, headerBytes, 0, headerLen);
                String keyId = new String(payload, ENVELOPE_MAGIC.length + 1, keyIdLen, StandardCharsets.UTF_8);

                SecretKey secretKey = keyring.get(keyId);
                if (secretKey == null) {
                    throw new BusinessException(ErrorCode.INTERNAL_SERVER_ERROR,
                            "Không tìm thấy khóa giải mã tương ứng với key_id='" + keyId + "' trong cấu hình xoay khóa Vault.");
                }

                byte[] iv = new byte[GCM_IV_LENGTH_BYTES];
                System.arraycopy(payload, headerLen, iv, 0, GCM_IV_LENGTH_BYTES);

                int cipherOffset = headerLen + GCM_IV_LENGTH_BYTES;
                byte[] cipherBytes = new byte[payload.length - cipherOffset];
                System.arraycopy(payload, cipherOffset, cipherBytes, 0, cipherBytes.length);

                Cipher cipher = Cipher.getInstance(ALGORITHM);
                GCMParameterSpec spec = new GCMParameterSpec(GCM_TAG_LENGTH_BITS, iv);
                cipher.init(Cipher.DECRYPT_MODE, secretKey, spec);
                cipher.updateAAD(headerBytes);
                return cipher.doFinal(cipherBytes);
            }

            // Legacy headerless format: [12-byte IV] + [Ciphertext + 16-byte GCM Tag]
            ByteBuffer byteBuffer = ByteBuffer.wrap(payload);
            byte[] iv = new byte[GCM_IV_LENGTH_BYTES];
            byteBuffer.get(iv);

            byte[] cipherBytes = new byte[byteBuffer.remaining()];
            byteBuffer.get(cipherBytes);

            Exception lastError = null;
            for (SecretKey candidateKey : keyring.values()) {
                try {
                    Cipher cipher = Cipher.getInstance(ALGORITHM);
                    GCMParameterSpec spec = new GCMParameterSpec(GCM_TAG_LENGTH_BITS, iv);
                    cipher.init(Cipher.DECRYPT_MODE, candidateKey, spec);
                    return cipher.doFinal(cipherBytes);
                } catch (Exception ex) {
                    lastError = ex;
                }
            }
            throw lastError != null ? lastError : new IllegalStateException("No Vault decryption keys configured");

        } catch (BusinessException be) {
            throw be;
        } catch (Exception e) {
            log.error("AES-GCM decryption failed: {}", e.getMessage(), e);
            throw new BusinessException(ErrorCode.INTERNAL_SERVER_ERROR, "Lỗi giải mã hoặc dữ liệu bảo mật bị can thiệp trái phép.");
        }
    }

    private boolean hasEnvelopeMagic(byte[] payload) {
        if (payload == null || payload.length < ENVELOPE_MAGIC.length) {
            return false;
        }
        for (int i = 0; i < ENVELOPE_MAGIC.length; i++) {
            if (payload[i] != ENVELOPE_MAGIC[i]) {
                return false;
            }
        }
        return true;
    }

    private void uploadToMinio(String objectName, byte[] bytes) {
        try {
            ensureBucketExists();
            minioClient.putObject(
                    PutObjectArgs.builder()
                            .bucket(bucketName)
                            .object(objectName)
                            .stream(new ByteArrayInputStream(bytes), bytes.length, -1)
                            .contentType("application/octet-stream")
                            .build()
            );
            log.debug("Uploaded {} bytes to MinIO object: {}/{}", bytes.length, bucketName, objectName);
        } catch (Exception e) {
            if (failClosed) {
                log.error("MinIO upload failed (fail-closed): {}", e.getMessage());
                throw new BusinessException(ErrorCode.STORAGE_UNAVAILABLE,
                        "Kho lưu trữ đối tượng mã hóa MinIO không khả dụng: " + e.getMessage());
            }
            log.warn("MinIO upload failed (fail-open override active): {}", e.getMessage());
        }
    }

    private byte[] downloadFromMinio(String objectName) {
        try {
            try (InputStream is = minioClient.getObject(
                    GetObjectArgs.builder()
                            .bucket(bucketName)
                            .object(objectName)
                            .build())) {
                return is.readAllBytes();
            }
        } catch (Exception e) {
            log.error("Failed to read object from MinIO: {}", e.getMessage());
            throw new BusinessException(ErrorCode.RESOURCE_NOT_FOUND, "Không thể tải tệp mã hóa từ MinIO: " + e.getMessage());
        }
    }

    /**
     * Purges expired encrypted vault documents (MinIO ciphertext first, then PostgreSQL metadata).
     * If MinIO deletion fails for an object, its DB record is preserved for retry on the next sweep.
     */
    public int purgeExpiredVaultDocuments(int maxBatchSize) {
        int limit = Math.max(1, maxBatchSize);
        java.util.List<VaultDocument> expired = documentRepository.findByExpiresAtBefore(OffsetDateTime.now());
        if (expired == null || expired.isEmpty()) {
            return 0;
        }
        int purged = 0;
        for (VaultDocument doc : expired) {
            if (purged >= limit) {
                break;
            }
            String objectPath = doc.getMinioObjectPath();
            if (minioClient != null && objectPath != null && !objectPath.isBlank()) {
                try {
                    minioClient.removeObject(
                            RemoveObjectArgs.builder()
                                    .bucket(bucketName)
                                    .object(objectPath)
                                    .build()
                    );
                } catch (Exception ex) {
                    log.warn("Retention purge skipped VaultDocument [{}] because MinIO delete failed for {}/{}: {}",
                            doc.getDocumentCode(), bucketName, objectPath, ex.getMessage());
                    continue;
                }
            }
            documentRepository.delete(doc);
            purged++;
        }
        if (purged > 0) {
            log.info("Retention purge removed {} expired VaultDocument(s) from MinIO & PostgreSQL", purged);
        }
        return purged;
    }

    private void removeFromMinioBestEffort(String objectName) {
        if (minioClient == null || objectName == null || objectName.isBlank()) {
            return;
        }
        try {
            minioClient.removeObject(
                    RemoveObjectArgs.builder()
                            .bucket(bucketName)
                            .object(objectName)
                            .build()
            );
            log.info("Compensating delete removed orphan MinIO object: {}/{}", bucketName, objectName);
        } catch (Exception ex) {
            log.warn("Best-effort compensating MinIO delete failed for {}/{}: {}", bucketName, objectName, ex.getMessage());
        }
    }

    private void ensureBucketExists() throws Exception {
        boolean exists = minioClient.bucketExists(BucketExistsArgs.builder().bucket(bucketName).build());
        if (!exists) {
            minioClient.makeBucket(MakeBucketArgs.builder().bucket(bucketName).build());
            log.info("Created MinIO bucket: {}", bucketName);
        }
    }

    private SecretKey getSecretKey() {
        return validateAndBuildSecretKey(rawEncryptionKey, "VAULT_ENCRYPTION_KEY (smartward.vault.encryption-key)");
    }

    private String resolveActiveKeyId() {
        String id = (activeKeyId == null || activeKeyId.isBlank()) ? "v1" : activeKeyId.trim();
        byte[] bytes = id.getBytes(StandardCharsets.UTF_8);
        if (bytes.length > MAX_KEY_ID_BYTES || !id.matches("^[A-Za-z0-9._-]+$")) {
            throw new BusinessException(ErrorCode.INTERNAL_SERVER_ERROR,
                    "smartward.vault.active-key-id không hợp lệ (chỉ cho phép tối đa 64 ký tự chữ, số, '.', '_', '-').");
        }
        return id;
    }

    private Map<String, SecretKey> resolveKeyring() {
        Map<String, SecretKey> keyring = new LinkedHashMap<>();
        String currentId = resolveActiveKeyId();
        keyring.put(currentId, getSecretKey());

        if (previousKeysSpec != null && !previousKeysSpec.isBlank()) {
            String[] entries = previousKeysSpec.split("[,;\\r?\\n]+");
            for (String entry : entries) {
                String trimmed = entry.trim();
                if (trimmed.isEmpty()) {
                    continue;
                }
                int sep = trimmed.indexOf(':');
                if (sep <= 0 || sep >= trimmed.length() - 1) {
                    throw new BusinessException(ErrorCode.INTERNAL_SERVER_ERROR,
                            "Định dạng VAULT_PREVIOUS_KEYS không hợp lệ (yêu cầu dạng keyId:secret, phân tách bằng dấu phẩy).");
                }
                String keyId = trimmed.substring(0, sep).trim();
                String keyMaterial = trimmed.substring(sep + 1).trim();
                if (!keyId.matches("^[A-Za-z0-9._-]+$") || keyId.length() > MAX_KEY_ID_BYTES) {
                    throw new BusinessException(ErrorCode.INTERNAL_SERVER_ERROR,
                            "key_id trong VAULT_PREVIOUS_KEYS không hợp lệ: " + keyId);
                }
                keyring.putIfAbsent(keyId, validateAndBuildSecretKey(keyMaterial, "VAULT_PREVIOUS_KEYS[" + keyId + "]"));
            }
        }
        return keyring;
    }

    private SecretKey validateAndBuildSecretKey(String rawKey, String keyLabel) {
        if (rawKey == null || rawKey.isBlank()) {
            throw new BusinessException(ErrorCode.INTERNAL_SERVER_ERROR,
                    "Chưa cấu hình khóa mã hóa " + keyLabel + ". Bắt buộc cấu hình khóa 256-bit (32 bytes).");
        }
        String effective = rawKey.trim();
        byte[] keyBytes = effective.getBytes(StandardCharsets.UTF_8);
        if (keyBytes.length < 32) {
            throw new BusinessException(ErrorCode.INTERNAL_SERVER_ERROR,
                    "Khóa mã hóa " + keyLabel + " không đủ độ dài an toàn (yêu cầu tối thiểu 32 bytes cho AES-256-GCM).");
        }
        String lower = effective.toLowerCase();
        if (lower.contains("changeme") || lower.contains("devtest") || lower.contains("fallback")) {
            throw new BusinessException(ErrorCode.INTERNAL_SERVER_ERROR,
                    keyLabel + " không được chứa từ khóa placeholder mẫu (ChangeMe, DevTest, Fallback).");
        }
        byte[] finalKey = new byte[32]; // 256 bits
        System.arraycopy(keyBytes, 0, finalKey, 0, 32);
        return new SecretKeySpec(finalKey, "AES");
    }

    private String generateDocumentCode() {
        String ts = LocalDateTime.now().format(DateTimeFormatter.ofPattern("yyyyMMdd_HHmmss"));
        String rand = UUID.randomUUID().toString().substring(0, 4).toUpperCase();
        return "DOC_" + ts + "_" + rand;
    }

    public static String sha256Hex(String input) {
        if (input == null) return null;
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest(input.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder(digest.length * 2);
            for (byte b : digest) {
                sb.append(String.format("%02x", b));
            }
            return sb.toString();
        } catch (Exception e) {
            throw new IllegalStateException("SHA-256 not available", e);
        }
    }
}
