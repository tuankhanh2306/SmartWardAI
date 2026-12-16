package vn.edu.uth.smartward.ward;

import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import vn.edu.uth.smartward.common.ApiResponse;
import vn.edu.uth.smartward.security.OfficerAuthService;

import java.util.List;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class WardContactController {
    private final WardContactDirectory directory;

    public record Publication(boolean pilot, List<WardContactDirectory.Entry> entries) {}
    public record Publish(long revision, boolean visible) {}

    @GetMapping("/wards/{wardCode}/contacts")
    public ResponseEntity<ApiResponse<Publication>> published(@PathVariable String wardCode) {
        return noCache(new Publication(directory.isPilot(wardCode), directory.published(wardCode)));
    }

    @GetMapping("/issues/officer/ward-contacts")
    public ResponseEntity<ApiResponse<List<WardContactDirectory.Draft>>> drafts(HttpServletRequest request) {
        return noCache(directory.drafts(principal(request)));
    }

    @PutMapping("/issues/officer/ward-contacts/{category}")
    public ResponseEntity<ApiResponse<List<WardContactDirectory.Draft>>> save(@PathVariable String category,
            @RequestBody WardContactDirectory.Save input, HttpServletRequest request) {
        directory.save(category, input, principal(request));
        return drafts(request);
    }

    @PutMapping("/issues/officer/ward-contacts/{category}/publication")
    public ResponseEntity<ApiResponse<List<WardContactDirectory.Draft>>> publish(@PathVariable String category,
            @RequestBody Publish input, HttpServletRequest request) {
        directory.publish(category, input.revision(), input.visible(), principal(request));
        return drafts(request);
    }

    private OfficerAuthService.OfficerPrincipal principal(HttpServletRequest request) {
        return (OfficerAuthService.OfficerPrincipal) request.getAttribute("officerPrincipal");
    }

    private <T> ResponseEntity<ApiResponse<T>> noCache(T data) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(ApiResponse.ok(data));
    }
}
