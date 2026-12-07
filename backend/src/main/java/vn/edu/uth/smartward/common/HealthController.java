package vn.edu.uth.smartward.common;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import vn.edu.uth.smartward.rag.ProcedureDataSeeder;

import java.util.LinkedHashMap;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/health")
@Tag(name = "Health Check", description = "Kiểm tra trạng thái hoạt động của hệ thống SmartWard AI")
public class HealthController {

    private ProcedureDataSeeder procedureDataSeeder;

    @Autowired(required = false)
    void setProcedureDataSeeder(ProcedureDataSeeder procedureDataSeeder) {
        this.procedureDataSeeder = procedureDataSeeder;
    }

    @GetMapping
    @Operation(summary = "Kiểm tra sức khỏe hệ thống (Health check)")
    public ResponseEntity<ApiResponse<Map<String, Object>>> checkHealth() {
        // SEC-03: Sanitize /health - minimal public surface, no author metadata or stack traces
        Map<String, Object> status = new LinkedHashMap<>();
        status.put("application", "SmartWard AI Backend");
        status.put("status", "UP");
        if (procedureDataSeeder != null) {
            status.put("ragIndex", procedureDataSeeder.getSyncStatusSnapshot());
        }
        return ResponseEntity.ok(ApiResponse.ok("SmartWard AI Backend is running smoothly", status));
    }
}
