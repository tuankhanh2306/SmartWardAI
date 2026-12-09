package vn.edu.uth.smartward.triage;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface IssueClusterRepository extends JpaRepository<IssueCluster, Long> {

    Optional<IssueCluster> findByClusterCode(String clusterCode);

    @EntityGraph(attributePaths = {"reports"})
    List<IssueCluster> findByCategoryAndStatus(String category, String status);

    @EntityGraph(attributePaths = {"reports"})
    List<IssueCluster> findByStatus(String status);

    @Query("""
            SELECT c.id FROM IssueCluster c
            WHERE UPPER(c.wardCode) = UPPER(:wardCode)
              AND UPPER(c.status) IN :statuses
            ORDER BY c.lastReportedAt DESC, c.id DESC
            """)
    List<Long> findPageIdsByWardCodeAndStatusIn(
            @Param("wardCode") String wardCode,
            @Param("statuses") Collection<String> statuses,
            Pageable pageable);

    @EntityGraph(attributePaths = {"reports"})
    @Query("SELECT DISTINCT c FROM IssueCluster c WHERE c.id IN :ids")
    List<IssueCluster> findAllWithReportsByIdIn(@Param("ids") Collection<Long> ids);

    List<IssueCluster> findByStatusOrderByLastReportedAtDesc(String status, Pageable pageable);
}
