package vn.edu.uth.smartward.triage;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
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

    @EntityGraph(attributePaths = {"reports"})
    List<IssueCluster> findByWardCodeIgnoreCaseAndStatusInOrderByLastReportedAtDesc(
            String wardCode, Collection<String> statuses, Pageable pageable);

    List<IssueCluster> findByStatusOrderByLastReportedAtDesc(String status, Pageable pageable);
}
