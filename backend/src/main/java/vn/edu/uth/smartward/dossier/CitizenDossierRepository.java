package vn.edu.uth.smartward.dossier;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

@Repository
public interface CitizenDossierRepository extends JpaRepository<CitizenDossier, Long> {

    Optional<CitizenDossier> findByDossierCode(String dossierCode);

    Optional<CitizenDossier> findByDossierCodeIgnoreCase(String dossierCode);

    Optional<CitizenDossier> findByAppointmentCodeIgnoreCase(String appointmentCode);

    Optional<CitizenDossier> findByIdempotencyKey(String idempotencyKey);

    long countByCitizenCccdAndCreatedAtGreaterThanEqualAndCreatedAtLessThan(
            String citizenCccd, Instant startInclusive, Instant endExclusive);

    List<CitizenDossier> findTop2ByWardCodeIgnoreCaseAndReceivingAgencyIgnoreCaseAndOfficialReceiptNoIgnoreCaseAndReceiptVerifiedAtIsNotNull(
            String wardCode, String agency, String number);

    boolean existsByDossierCode(String dossierCode);

    long countByDossierCodeStartingWith(String prefix);

    List<CitizenDossier> findByWardCodeIgnoreCaseOrderByCreatedAtDesc(String wardCode);

    List<CitizenDossier> findByWardCodeIgnoreCaseAndStatusIgnoreCaseOrderByCreatedAtDesc(String wardCode, String status);

    List<CitizenDossier> findByStatusIgnoreCaseOrderByCreatedAtDesc(String status);

    List<CitizenDossier> findAllByOrderByCreatedAtDesc();

    @Query(value = """
            SELECT DISTINCT cd.ward_code
            FROM citizen_dossiers cd
            WHERE cd.vault_doc_ids IS NOT NULL
              AND jsonb_typeof(cd.vault_doc_ids) = 'array'
              AND EXISTS (
                  SELECT 1
                  FROM jsonb_array_elements_text(
                      CASE WHEN jsonb_typeof(cd.vault_doc_ids) = 'array' THEN cd.vault_doc_ids ELSE '[]'::jsonb END
                  ) AS elem(ref)
                  WHERE elem.ref = :tokenRef OR elem.ref = :docCode
              )
            """, nativeQuery = true)
    List<String> findDistinctWardCodesByVaultRef(@Param("tokenRef") String tokenRef, @Param("docCode") String docCode);
}
