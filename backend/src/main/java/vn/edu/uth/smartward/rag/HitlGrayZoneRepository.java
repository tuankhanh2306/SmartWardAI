package vn.edu.uth.smartward.rag;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface HitlGrayZoneRepository extends JpaRepository<HitlGrayZoneItem, String> {

    boolean existsByQueryIgnoreCase(String query);

    boolean existsByQueryIgnoreCaseAndWardCodeIgnoreCase(String query, String wardCode);

    List<HitlGrayZoneItem> findAllByOrderByCreatedAtTsDesc();

    List<HitlGrayZoneItem> findByWardCodeIgnoreCaseOrderByCreatedAtTsDesc(String wardCode);

    Optional<HitlGrayZoneItem> findFirstByQueryIgnoreCaseAndStatusOrderByCreatedAtTsDesc(String query, String status);

    Optional<HitlGrayZoneItem> findFirstByQueryIgnoreCaseAndWardCodeIgnoreCaseAndStatusOrderByCreatedAtTsDesc(
            String query, String wardCode, String status);
}
