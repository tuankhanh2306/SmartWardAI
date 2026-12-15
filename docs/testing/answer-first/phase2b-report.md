# Báo cáo Giai đoạn 2b — Tách thủ tục đang trao đổi khỏi ý định của lượt hiện tại

**Ngày đánh giá:** 15/12/2026  
**Nhánh làm việc:** `feature/chat-answer-first` | **Mốc gốc trước Giai đoạn 2b:** `df780f7` (tổ tiên đã xác minh: `develop@3ce7669`, chứa `feature/chat-direct-answers@166a846`).  
**Phạm vi kiểm tra:** Logic dùng chung (`shared/`), bản mirror Web (`frontend/src/utils/`) và Mobile (`mobile/src/core/`), lớp trình bày Web (`CitizenPortal.tsx`, `citizenActionNavigation.ts`) và Mobile (`ChatTurnCard.tsx`, `mobileActionNavigation.ts`, `chatScrollController.ts`, `LegalRagChatScreen.tsx`), ma trận dev tự đánh giá, hồi quy tự động và stack Docker API cô lập (cold, Redis sạch, Gemini OFF).

---

## 1. Nền và phạm vi

- **Kiểm tra nhánh và tổ tiên trước khi sửa:**
  - `HEAD` ban đầu là `df780f7` (`fix(chat): refresh requested information on procedure follow-ups`), nằm trên `0338441`, `1d474c9`, `32d162f`, `2c5a521`, cùng tổ tiên trực tiếp `develop@3ce7669`.
  - Working tree trước khi sửa có `0` thay đổi tracked; giữ nguyên toàn bộ file untracked sẵn của người dùng, không tạo nhánh mới, không nhập `feature/answer-first-data`, không merge và không push.
- **Các ràng buộc giữ nguyên (đã kiểm chứng bằng `git diff`):**
  - `git diff develop..HEAD -- backend/`: **0 dòng** (không sửa Java RAG, router, ngưỡng `0.78/0.42` & `0.60/0.48`, 11 cặp dễ nhầm, quyền, citation hay HITL).
  - `shared/publicCatalogFacts.ts`, `frontend/src/utils/publicCatalogFacts.ts`, `mobile/src/core/publicCatalogFacts.ts`: toàn bộ `humanApproved` của 40 thủ tục giữ `false`, không tự điền hay sửa dữ liệu duyệt.
  - Cờ mặc định trong `shared/directAnswerFlags.ts`: `compactDirectAnswerEnabled = false`, `publicCatalogCardEnabled = false`; biến `SMARTWARD_CHAT_LLM_ANSWER_ENABLED=false`, `SMARTWARD_AGENT_LLM_PLANNER_ENABLED=false`.
  - Không mở, đọc hoặc chạy `real-holdout-30.json`.

---

## 2. Cơ chế xác định chủ đề – ý định – câu hỏi chờ, gốc lỗi và cách sửa

### 2.1. Kiến trúc hiện tại
- **Phân tích ý định lượt đơn (`shared/chatIntentParser.ts` — `parseChatIntent`):** Trích xuất hành động (`action`), thủ tục nêu rõ với cơ chế bao phủ span dài trên danh mục 40 TTHC (`explicitProcedure`), danh sách dữ kiện được hỏi theo thứ tự xuất hiện (`FEE`, `TIME`, `LOCATION`, `DOCUMENTS`), điều kiện (`timely60d`, `overdue`, `perCopyVsWholeDossier`, `residencyDays`, `hasForeignElement`), phủ định/sửa ý và tín hiệu mất giấy tờ (`isLostDocumentQuery`).
- **Bộ khung ngữ cảnh đa lượt (`shared/chatContextFrame.ts`):**
  - `advanceContextOnUserInput`: Nhận `ChatContextFrame` hiện tại và câu người dùng (`outboundQuery` luôn giữ nguyên bản gốc), xử lý thoát chủ đề ngoài phạm vi/small-talk, phản hồi câu hỏi làm rõ `WHICH_PROCEDURE`/`REGISTRATION_YEAR`, mở hoặc chuyển thủ tục (`documentInFocus`), cập nhật `requestedFact`/`requestedFacts`, kịch bản tình huống (`activeScenario`), và `confirmedFacts`.
  - `updateContextAfterBotReply`: Cập nhật `documentInFocus` theo phản hồi thực tế (nếu không mâu thuẫn với thủ tục người dùng đã chốt), ghi nhận `pendingQuestion` từ tín hiệu tường minh hoặc câu hỏi kết thúc bằng `?`, và reset hoàn toàn khi bị chặn an toàn (`permissionDenied` / `injectionBlocked`) hoặc bị scope router từ chối.
- **Bộ phân giải & đóng gói hiển thị (`shared/directAnswerResolver.ts` — `resolveDirectAnswer`, `shared/compactChatAnswer.ts` — `buildCompactChatAnswer`):** Kiểm tra hậu quyết định theo thứ tự: an toàn `SAFETY_BLOCKED` → khẩn cấp `EMERGENCY_SUPPORT` → bức xúc/chờ lâu → chào hỏi → ngoài phạm vi/thời tiết → tình huống chuyên biệt (`SCENARIO_GUIDANCE`) / làm thay–ở xa (`PROXY_OR_REMOTE_GUIDANCE`) → HITL/ABSTAIN → thiếu ngữ cảnh → cổng kiểm soát dữ kiện (7 điều kiện catalog hoặc citation RAG hợp lệ).
- **Điểm gọi trên UI:** Web ([CitizenPortal.tsx](file:///e:/SmartWardAI/frontend/src/pages/CitizenPortal.tsx#L128-L213) — `buildBotChatMessage` & `StructuredBotMessage`) và Mobile ([LegalRagChatScreen.tsx](file:///e:/SmartWardAI/mobile/src/screens/LegalRagChatScreen.tsx#L348-L453) — `finalizeTurnReply` & [ChatTurnCard.tsx](file:///e:/SmartWardAI/mobile/src/components/ChatTurnCard.tsx)).

### 2.2. Các gốc lỗi phát hiện ở `df780f7`
1. **Dính ý định cũ (`FEE`/`DOCUMENTS`) sang lượt `HOW_TO` có điều kiện hoặc câu nối tiếp thiếu tên thủ tục:**
   - Tại [chatContextFrame.ts](file:///e:/SmartWardAI/shared/chatContextFrame.ts#L1844) trên `df780f7`, `keepPreviousFact = !isCopyOrExplicitSwitch && (sameScenarioFamily || addsCondition)` khiến câu `"tôi làm giấy khai sinh đúng hạn"` (sau `"phí khai sinh bao nhiêu"`) vẫn giữ `FEE` vì có điều kiện `timely60d=true`.
   - Lượt nối tiếp thiếu tên thủ tục dạng `"Cách làm như thế nào?"` (không có `requestedFact` cụ thể) bị rơi xuống nhánh mặc định cuối hàm (`return { ...currentFrame }`) nên giữ nguyên `DOCUMENTS`/`FEE` cũ.
2. **Nhận diện sai `proxy` vs `hồ sơ` và thiếu từ khóa tự nhiên:**
   - Từ ghép `"nộp hồ sơ"`, `"làm hồ sơ"` chứa chuỗi con `"nộp hộ"` / `"làm hộ"` nếu không chặn `ho\s+so`; cụm `"cần mang gì?"`, `"mất tầm mấy tiếng?"`, `"mất tầm mấy giờ?"` chưa có trong mẫu `DOCUMENTS`/`TIME`; `"tính theo từng bản hay cả hồ sơ?"` kích hoạt nhầm `DOCUMENTS` do chữ `"hồ sơ"`; `detectRequestedFact` cục bộ không qua `stripNonDocumentPhrases` nên `"Tôi làm hồ sơ trợ cấp xã hội"` dính nhầm `DOCUMENTS`.
   - Lời mô tả thời lượng như `"Làm giấy khai sinh mất khoảng bao lâu?"` chứa trạng ngữ `"khoảng"`/`"tầm"` giữa `"mất"` và `"bao lâu"`, nên trượt khỏi regex loại trừ và bị hiểu nhầm là mất giấy tờ.
3. **Đổi thủ tục xóa mất slot mới và không chặn scenario cướp câu `DOCUMENTS`/`HOW_TO` thuần:**
   - Khi `isCopyOrExplicitSwitch === true`, `df780f7` ghi đè `confirmedFacts` bằng object chỉ gồm 4 trường điều kiện, làm rớt toàn bộ slot mới vừa trích xuất khi đổi sang kịch bản khác (như `certificationDocState` hay `socialAge`).
   - Câu hỏi thẳng giấy tờ hoặc cách làm chung của `TTHC-HT-13` (`"Đăng ký khai tử cần giấy tờ gì?"`), `TTHC-HT-04` (`"Cấp bản sao khai sinh cần mang giấy tờ gì?"`), `TTHC-BT-01` (`"Tôi muốn làm thủ tục trợ cấp xã hội"`) bị kéo nhầm vào scenario hỏi phân nhánh.
4. **Thống kê nội bộ chưa reset ngữ cảnh ngay tại lượt người dùng & giữ nguyên vị trí đọc Mobile:**
   - Câu hỏi thống kê nội bộ có nhắc từ khóa thủ tục (ví dụ `"bao nhiêu hồ sơ khai sinh tồn đọng chưa xử lý?"`) chưa thoát chủ đề ngay ở `advanceContextOnUserInput`.
   - Trên Mobile ([chatScrollController.ts](file:///e:/SmartWardAI/mobile/src/core/chatScrollController.ts)), `anchoredTurnId` chưa được xóa khi người dùng bắt đầu kéo (`onScrollBeginDrag`), cuộn lên (`scrolledUp`) hoặc khi phản hồi bất đồng bộ cập nhật chiều cao thẻ, dễ kích hoạt `scrollTo` ngoài ý muốn khi `onLayout` bắn lại.

### 2.3. Quy tắc chung đã sửa
- **Tách chủ đề khỏi ý định tại `shared/chatIntentParser.ts`, `shared/chatContextTypes.ts`, `shared/chatContextFrame.ts` (đồng bộ SHA-256 sang Web và Mobile):**
  - Bổ sung `turnIntent`, `isHowToIntent`, `isProxyRequest` (dùng negative lookahead `(?!\s+so\b)` để không nhầm với `"hồ sơ"`), `isRemoteRequest`, `isInternalStatsQuery`, `isConditionOnlyFollowUp`, cùng hàm dùng chung `isLostDocumentQueryText`.
  - Lượt `HOW_TO` nêu rõ thủ tục (kể cả có điều kiện như `"tôi làm giấy khai sinh đúng hạn"`) giữ thủ tục trong `documentInFocus`, cập nhật điều kiện mới và xóa `requestedFact`/`requestedFacts` cũ (`keepPreviousFact` chỉ bật khi tiếp tục cùng kịch bản, trả lời `pendingQuestion` đang mở hoặc bổ sung điều kiện thuần trên chính câu hỏi dữ kiện đang mở mà không có ý định `HOW_TO`/`PROXY`/`REMOTE`).
  - Lượt nối tiếp thiếu tên thủ tục: nếu là `HOW_TO`/`PROXY`/`REMOTE` thì giữ `documentInFocus`, xóa `requestedFact` cũ; nếu là `isConditionOnlyFollowUp` khi đang mở câu hỏi dữ kiện thì giữ nguyên `documentInFocus` & `requestedFact` và cập nhật điều kiện.
  - Khi chuyển thủ tục (`switching || isExplicitCorrection`), khởi tạo `baseConfirmed = {}` sạch điều kiện thủ tục cũ và gán thẳng `confirmedFacts: baseConfirmed` đã nạp đủ slot mới.
  - Thống kê nội bộ (`isInternalStatsQuery`), thời tiết, ngoài phạm vi (gồm CCCD) luôn thoát chủ đề ngay tại Bước 1; `SAFETY_BLOCKED` luôn ưu tiên đầu bảng, không bị kịch bản ghi đè.
- **Trình bày tình huống làm thay / ở xa & chống cuộn Mobile:**
  - Thêm chế độ `PROXY_OR_REMOTE_GUIDANCE` trong `directAnswerResolver.ts` & `compactChatAnswer.ts` (hiển thị cả ở `OFF/OFF` và `ON/ON` qua `shouldRenderCompactAnswerCard` / `shouldRenderCompactTurnCard`), mở rộng nhánh `CLARIFY` trên thủ tục đã biết cho cả lượt nối tiếp `HOW_TO`, giữ link tra cứu công bố ở nút bấm và nội dung sao chép mà không lặp URL thô trong `summary`.
  - Thêm `onUserScrollDragStart` và xóa `anchoredTurnId` trong `updateScrollMetrics(scrolledUp)` và `onAsyncReplySettled` ở `mobile/src/core/chatScrollController.ts` + gắn `onScrollBeginDrag` trên `ScrollView` của `LegalRagChatScreen.tsx`.

---

## 3. Bảng kết quả trước–sau và toàn bộ ca trượt

**Nhãn ma trận:** *"Bộ dev của agent, tự đánh giá, dùng để sửa"* ([phase2b-dev-matrix.json](file:///e:/SmartWardAI/docs/testing/answer-first/phase2b-dev-matrix.json): 50 câu đơn trên 10 thủ tục × 5 nhu cầu; 26 chuỗi 2–4 lượt).

| Lát cắt / Lớp kiểm chứng | Trước sửa (`df780f7`) | Sau sửa | Ghi chú phân tầng & phạm vi |
| --- | :---: | :---: | --- |
| Câu đơn — Logic dùng chung Web `ON/ON` (mô phỏng) | **40/50** | **50/50** | +10 ca (`ST-02, ST-13, ST-14, ST-18, ST-19, ST-39, ST-42, ST-43, ST-45, ST-49`) |
| Câu đơn — Logic dùng chung Mobile `ON/ON` (mô phỏng) | **40/50** | **50/50** | Khớp 100% Web |
| Chuỗi 2–4 lượt — Logic Web + Renderer `OFF/OFF` (mô phỏng) | **9/26** | **25/26** | Trượt 1 ca (`CH-23`, không đổi kỳ vọng để che) |
| Chuỗi 2–4 lượt — Logic Web + Renderer `ON/ON` (mô phỏng) | **9/26** | **25/26** | Khớp 100% `OFF/OFF` |
| Chuỗi 2–4 lượt — Logic Mobile + Renderer `ON/ON` (mô phỏng) | **9/26** | **25/26** | Khớp 100% Web |
| Chuỗi 2–4 lượt — Mobile Offline thật (`evaluateOfflineLegalRag`, `OFF/OFF`) | **9/26** | **25/26** | Dùng bộ từ khóa/ngữ nghĩa offline thật trên Mobile |
| Hồi quy Web (`answerFirstMatrix`, `directAnswers`, `chatContextFrame`, `chatIntentParser`) | N/A | **100% PASS** | Bổ sung case Phase 2b; `88/88` overlap; `44/44` integrity |
| Web build + Playwright mock E2E + `CI_FRONTEND_ONLY=true npm run test:all` | N/A | **PASS** | `npm run build` OK; `test_direct_answers_e2e.mjs` 5/5; `test:all` 13/13 (`QA-3.7` 7/7) |
| Mobile `tsc --noEmit` + Vitest (kể cả scroll controller) | N/A | **33/33 file (205/205)** | Đã thêm test `onUserScrollDragStart` & Phase 2b |
| Docker API thật cô lập (cold Redis sạch `DBSIZE=0`, Gemini OFF, 10 chuỗi) | N/A | **10/10 chuỗi HTTP 200** | Đã xác minh cô lập qua `benchIsolationGuard`; xem lưu ý `LIVE-07`/`08` bên dưới |
| Trình duyệt Playwright live trên `frontend/dist` qua API cô lập | N/A | **PASS (`OFF/OFF` & `ON/ON`)** | Chạy đủ chuỗi 3 lượt `LIVE-01`, nút nguồn & Chi tiết đúng, không lặp URL |
| Thiết bị vật lý (iPhone / Android) | Chưa thử | **Chưa thử thiết bị thật** | Cần chạy kiểm thử thao tác cuộn & Metro trên thiết bị thật riêng |

### Toàn bộ ca trượt còn lại (giữ nguyên kỳ vọng gốc, không che số)
1. **Trên ma trận dev (`phase2b-after-results.json` — cùng 1 ca trên cả 4 lát cắt Web OFF/ON và Mobile ON/Real-Offline):**
   - **`CH-23` lượt 1 (`"Mình xin bản sao giấy khai sinh hộ mẹ đang ở quê được không?"`):** Kỳ vọng ma trận ban đầu ghi `expectedIntent = "SCENARIO_GUIDANCE"`, trong khi sau sửa parser nhận diện `turnIntent = "PROXY_OR_REMOTE"` (vì `"xin ... hộ mẹ"` là làm thay) và renderer vẫn đi đúng nhánh `SCENARIO_GUIDANCE` (`CIVIL_EXTRACT` — Điều 63 Luật Hộ tịch 2014 và hướng dẫn văn bản ủy quyền). Đây là khác biệt giữa nhãn ý định cấp parser và nhánh tình huống cấp renderer, không phải lỗi nghiệp vụ.
2. **Lưu ý hành vi backend trên API Docker thật (`LIVE-07` lượt 3 & `LIVE-08` lượt 3):**
   - Trong `LIVE-07` (`"vậy mất mấy ngày?"` sau thời tiết) và `LIVE-08` (`"Cần giấy tờ gì?"` sau thống kê nội bộ), lớp client đã thoát chủ đề cũ (`clientTopicAfterTurn = null`) và gửi `history: []` sạch. Tuy nhiên endpoint `/api/v1/agent/chat` trên backend hiện tại tự khớp câu ngắn không lịch sử vào `TTHC-HT-01` / `TTHC-HT-02` với `ANSWER`, nên giao diện nhận thủ tục từ phản hồi server. Do Giai đoạn 2b cấm sửa Java RAG/matcher, hiện tượng này được tách thành tồn đọng phía RAG server.

*(Ghi chú chỉ số UI: Hai con số `808 ms` và `120 ms` hiển thị trên giao diện là thời gian app báo từ lúc gửi yêu cầu tới lúc nhận phản hồi, **không phải** chỉ số độ mượt khung hình/cuộn.)*

---

## 4. Nguyên văn câu bot ở từng lượt của 10 chuỗi đa dạng

Các chuỗi dưới đây được ghi nhận trực tiếp từ [phase2b-live-api-evidence.json](file:///e:/SmartWardAI/docs/testing/answer-first/phase2b-live-api-evidence.json) trên **Web qua API Docker cô lập (cold, Gemini OFF)** ở cả `OFF/OFF` (mặc định) và `ON/ON`, cùng đối chiếu nguyên văn thêm trên **Mobile Offline thật (`OFF/OFF`)** từ [phase2b-after-results.json](file:///e:/SmartWardAI/docs/testing/answer-first/phase2b-after-results.json).

### Chuỗi 1 (`LIVE-01`) — Khai sinh: hỏi phí → làm giấy khai sinh đúng hạn → Còn bao lâu?
- **Web (`OFF/OFF` qua API cô lập):**
  - Lượt 1 (`"phí khai sinh bao nhiêu"`): `"Mình chưa xác minh được mức lệ phí đăng ký khai sinh tại Phường Rạch Giá. Bạn có thể hỏi Bộ phận Một cửa để biết mức áp dụng nhé."` *(kèm nút `Kiểm tra nguồn công bố` & `Nơi tiếp nhận Một cửa`)*
  - Lượt 2 (`"tôi làm giấy khai sinh đúng hạn"`): `"Bạn có thể mở hướng dẫn đăng ký khai sinh để xem giấy tờ cần chuẩn bị và cách nộp hồ sơ."` *(kèm nút `Xem hướng dẫn thủ tục` & `Nơi tiếp nhận Một cửa`)*
  - Lượt 3 (`"Còn bao lâu?"`): `"Thời hạn giải quyết (TTHC-HT-01): Thủ tục: Thủ tục đăng ký khai sinh. Cơ quan có thẩm quyền giải quyết: Bộ Tư pháp. Thời hạn giải quyết: ONLINE: 1 ngày | POSTAL: 1 ngày | DIRECT: 1 ngày. Mức phí/lệ phí: Miễn phí / Không thu lệ phí. ..."`
- **Web (`ON/ON` qua API cô lập):** Lượt 1–2 giữ gọn giống trên; Lượt 3: `"Thời hạn giải quyết là 1 ngày (áp dụng cho nộp trực tiếp, trực tuyến và bưu chính)."`
- **Mobile Offline thật (`OFF/OFF`, `CH-01`):** Lượt 1: `"Chưa xác minh được lệ phí từ nguồn trích dẫn hợp lệ.\nBạn có thể hỏi Bộ phận Một cửa Phường Rạch Giá để xác nhận trước khi nộp hồ sơ."` → Lượt 2: trả đủ 5 phần Đăng ký khai sinh (không dính `FEE`) → Lượt 3: `"Mình chưa xác minh được thời hạn của thủ tục đăng ký khai sinh tại Phường Rạch Giá từ nguồn đã duyệt.\nBạn có thể hỏi Bộ phận Một cửa Phường Rạch Giá để xác nhận trước khi nộp hồ sơ."`

### Chuỗi 2 (`LIVE-02`) — Kết hôn không dấu: hỏi phí → làm kết hôn lần đầu → còn bao lâu? (`Web OFF/OFF & ON/ON`)
- Lượt 1 (`"phi ket hon bao nhieu"`): `"Mình chưa xác minh được lệ phí của thủ tục đăng ký kết hôn tại Phường Rạch Giá từ nguồn đã duyệt.\nBạn có thể hỏi Bộ phận Một cửa Phường Rạch Giá để xác nhận trước khi nộp hồ sơ."`
- Lượt 2 (`"toi lam giay ket hon lan dau"`): `"Khi đăng ký kết hôn trong nước (TTHC-HT-02, mã DVCQG 1.000894), kể cả trường hợp hai bên khác tỉnh / khác quê, quy định hiện hành theo Nghị định 07/2025/NĐ-CP ... đã bỏ yêu cầu bắt buộc tự nộp Giấy xác nhận tình trạng hôn nhân (giấy độc thân) bản giấy..."`
- Lượt 3 (`"con bao lau?"`): `"Mình chưa xác minh được thời hạn của thủ tục đăng ký kết hôn tại Phường Rạch Giá từ nguồn đã duyệt.\nBạn có thể hỏi Bộ phận Một cửa Phường Rạch Giá để xác nhận trước khi nộp hồ sơ."`

### Chuỗi 3 (`LIVE-03`) — Tạm trú: hỏi phí → đăng ký tạm trú trên 30 ngày → Cần mang gì?
- **Web (`ON/ON` qua API cô lập):**
  - Lượt 1 (`"Lệ phí đăng ký tạm trú là bao nhiêu?"`): `"Lệ phí là Đăng ký tạm trú, gia hạn tạm trú (cá nhân, hộ gia đình): Trường hợp công dân nộp hồ sơ qua Cổng dịch vụ công quốc gia thu 7.000 đồng/lần đăng ký."`
  - Lượt 2 (`"Mình muốn đăng ký tạm trú trên 30 ngày"`): `"Bạn cần đăng ký tạm trú khi ở chỗ ở hợp pháp từ 30 ngày trở lên ngoài xã/phường thường trú. Chỗ trọ có cùng xã/phường với nơi bạn thường trú không?"`
  - Lượt 3 (`"Cần mang gì?"`): `"Mình chưa xác minh được giấy tờ cần mang của thủ tục đăng ký tạm trú tại Phường Rạch Giá từ nguồn đã duyệt.\nBạn có thể hỏi Bộ phận Một cửa Phường Rạch Giá để xác nhận trước khi nộp hồ sơ."`

### Chuỗi 4 (`LIVE-04`) — Chứng thực bản sao: hỏi phí → làm có bản chính → mất tầm mấy giờ? (`Web ON/ON qua API cô lập`)
- Lượt 1 (`"Chứng thực bản sao mất phí bao nhiêu?"`): `"Lệ phí là Miễn phí / Không thu lệ phí."`
- Lượt 2 (`"Tôi làm chứng thực bản sao có bản chính"`): `"Khi bạn đã có bản chính hợp lệ, bạn làm Chứng thực bản sao từ bản chính (thủ tục TTHC-CT-01, mã công bố tại An Giang 2.000815, theo Điều 7, Khoản 8 & 9 Điều 9, Điều 20, Điều 21 Nghị định 23/2015/NĐ-CP sửa đổi bởi Nghị định 280/2025/NĐ-CP hiệu lực 01/11/2025):..."`
- Lượt 3 (`"Chứng thực bản sao mất tầm mấy giờ?"`): `"Thời hạn giải quyết là Thời hạn thực hiện yêu cầu chứng thực phải được đảm bảo ngay trong ngày CQĐD tiếp nhận yêu cầu hoặc trong ngày làm việc tiếp theo nếu tiếp nhận yêu cầu sau 15 giờ."` *(lưu ý dữ liệu nguồn trong DB cho chứng thực đang gắn CQĐD — thuộc vấn đề dữ liệu mục 5)*.

### Chuỗi 5 (`LIVE-05`) — Khai tử: hỏi phí → làm có giấy báo tử → Nộp hồ sơ ở đâu? (`Web OFF/OFF & ON/ON qua API cô lập`)
- Lượt 1 (`"Đăng ký khai tử lệ phí bao nhiêu?"`): `"Mình chưa xác minh được lệ phí của thủ tục đăng ký khai tử tại Phường Rạch Giá từ nguồn đã duyệt.\nBạn có thể hỏi Bộ phận Một cửa Phường Rạch Giá để xác nhận trước khi nộp hồ sơ."`
- Lượt 2 (`"Mình muốn làm khai tử có giấy báo tử bệnh viện"`): `"Trường hợp người thân đã có Giấy báo tử do cơ sở y tế (hoặc cơ quan có thẩm quyền) cấp, bạn thực hiện Đăng ký khai tử (mã DVCQG 1.000656, ánh xạ nội bộ TTHC-HT-13...):..."`
- Lượt 3 (`"Nộp hồ sơ ở đâu?"`): `"Phản hồi trả về thuộc thủ tục khác (TTHC-CR-01), không khớp thủ tục bạn hỏi (TTHC-HT-13).\nBạn có thể hỏi Bộ phận Một cửa Phường Rạch Giá để xác nhận trước khi nộp hồ sơ."`

### Chuỗi 6 (`LIVE-06`) — Đổi thủ tục có điều kiện: Khai sinh đúng hạn → Kết hôn → Chứng thực photocopy (`Web ON/ON qua API cô lập`)
- Lượt 1 (`"Phí đăng ký khai sinh đúng hạn là bao nhiêu?"`): `"Mình chưa xác minh được mức lệ phí đăng ký khai sinh tại Phường Rạch Giá. Bạn có thể hỏi Bộ phận Một cửa để biết mức áp dụng nhé."`
- Lượt 2 (`"Tôi muốn đăng ký kết hôn"`): `"Bạn có thể mở hướng dẫn đăng ký kết hôn để xem giấy tờ cần chuẩn bị và cách nộp hồ sơ."` *(điều kiện `timely60d` từ khai sinh đã bị xóa)*
- Lượt 3 (`"Mình chỉ có bản photocopy đi chứng thực được không?"`): `"Chỉ có bản photo thì chưa đủ nếu cơ quan không có nguồn hợp lệ để đối chiếu. Bạn có bản chính hoặc giấy tờ đã tích hợp trên VNeID không?"` *(dù backend trả nhầm `TTHC-CT-07`, lớp hiển thị giữ `TTHC-CT-01` và giữ trọn slot `certificationDocState`)*.

### Chuỗi 7 (`LIVE-07`) — Thoát chủ đề thời tiết → câu nối tiếp thiếu ngữ cảnh → quay lại kết hôn (`Web ON/ON qua API cô lập`)
- Lượt 1 (`"Phí khai sinh bao nhiêu?"`): `"Mình chưa xác minh được mức lệ phí đăng ký khai sinh tại Phường Rạch Giá. Bạn có thể hỏi Bộ phận Một cửa để biết mức áp dụng nhé."`
- Lượt 2 (`"Hôm nay thời tiết thế nào?"`): `"Mình chưa xem được thời tiết trực tiếp. Bạn thử mở ứng dụng Thời tiết trên điện thoại nhé."` *(client xóa `TTHC-HT-01` khỏi ngữ cảnh)*
- Lượt 3 (`"vậy mất mấy ngày?"`): `"Thời hạn giải quyết là 1 ngày (áp dụng cho nộp trực tiếp, trực tuyến và bưu chính)."` *(client đã gửi `history: []` với `clientProc = null`, nhưng backend RAG matcher tự khớp thành `TTHC-HT-01`)*
- Lượt 4 (`"Đăng ký kết hôn mất bao lâu?"`): `"Mình chưa xác minh được thời hạn của thủ tục đăng ký kết hôn tại Phường Rạch Giá từ nguồn đã duyệt.\nBạn có thể hỏi Bộ phận Một cửa Phường Rạch Giá để xác nhận trước khi nộp hồ sơ."`

### Chuỗi 8 (`LIVE-08`) — Thoát chủ đề thống kê nội bộ → câu nối tiếp thiếu thủ tục (`Web ON/ON qua API cô lập`)
- Lượt 1 (`"Phí đăng ký kết hôn bao nhiêu?"`): `"Lệ phí là Miễn lệ phí. Phí cấp bản sao Trích lục kết hôn (nếu có yêu cầu) thực hiện theo quy định tại Thông tư số 281/2016/TT-BTC ngày 14/11/2016 của Bộ Tài chính."`
- Lượt 2 (`"Phường còn bao nhiêu phản ánh chưa xử lý?"`): `"Hệ thống chưa tìm thấy thông tin thủ tục đủ độ tin cậy để trả lời chắc chắn cho câu hỏi này. Câu hỏi đã được ghi nhận để cán bộ bổ sung vào kho kiến thức; trong lúc chờ, bà con vui lòng liên hệ trực tiếp Bộ phận Một cửa UBND Phường Rạch Giá, Tỉnh An Giang (Đường Nguyễn Trung Trực, Trung tâm Rạch Giá, Tỉnh An Giang) hoặc Tổng đài 18001096 để được hỗ trợ chính xác."` *(thoát `TTHC-HT-02` khỏi ngữ cảnh client)*
- Lượt 3 (`"Cần giấy tờ gì?"`): `"Giấy tờ chính: 27 mục giấy tờ theo quy định (mở Xem đủ hồ sơ để xem danh sách đầy đủ)."` *(client đã reset `clientProc = null` & gửi `history: []`, backend RAG tự khớp câu ngắn vào `TTHC-HT-02`)*.

### Chuỗi 9 (`LIVE-09`) — Trả lời câu hỏi làm rõ còn mở (Mất giấy khai sinh → bản chính → 2010 → không biết sổ, `Web ON/ON qua API cô lập`)
- Lượt 1 (`"Mình mất giấy khai sinh thì có cần làm lại không?"`): `"Mất giấy khai sinh chưa chắc phải đăng ký lại. Bạn mất bản chính, bản sao, giấy chứng sinh hay chưa từng đăng ký khai sinh?"`
- Lượt 2 (`"mất bản chính"`): `"Bạn có thể chọn trực tiếp trường hợp tương ứng ở các nút bên dưới hoặc mở Xem chi tiết để đối chiếu giấy tờ và điều kiện áp dụng."`
- Lượt 3 (`"2010"`): `"Để chốt hướng: Hiện tại Sổ hộ tịch tại UBND nơi đã đăng ký trước đây có còn lưu không, hay bạn chưa rõ tình trạng sổ ạ?"`
- Lượt 4 (`"không biết sổ còn không"`): `"Với trường hợp mất bản chính đăng ký năm 2010 (trước 01/01/2016) và chưa rõ Sổ hộ tịch còn lưu hay không, bước đầu tiên cần xác minh tại bộ phận hộ tịch: 1. Bước 1 — Liên hệ bộ phận Tư pháp – Hộ tịch để kiểm tra Sổ hộ tịch... 2. Bước 2 — Điều kiện áp dụng sau khi có kết quả kiểm tra sổ: ..."`

### Chuỗi 10 (`LIVE-10`) — Làm thay & ở xa (`Web OFF/OFF & ON/ON qua API cô lập`)
- Lượt 1 (`"Tôi đi làm đăng ký khai tử thay cho bà nội được không?"`): `"Với đăng ký khai tử, vợ/chồng, con, cha/mẹ hoặc người thân thích có thể trực tiếp đi khai tử cho người đã mất mà không cần giấy ủy quyền.\nNếu nhờ người ngoài không phải người thân thích đi nộp thay thì cần văn bản ủy quyền hợp pháp và giấy tờ tùy thân của người đi nộp."`
- Lượt 2 (`"Mình đang đi làm ăn xa có đăng ký tạm trú online được không?"`): `"Với đăng ký tạm trú, bạn có thể nộp hồ sơ trực tuyến qua Cổng DVC Bộ Công an, Cổng DVCQG hoặc VNeID bằng tài khoản định danh điện tử nếu có đủ giấy tờ chứng minh chỗ ở hợp pháp.\nTrường hợp cần chủ hộ xác nhận hoặc kiểm tra giấy tờ gốc, Công an Phường Rạch Giá sẽ hướng dẫn qua bước tiếp nhận trực tiếp."`

---

## 5. Tồn đọng dữ liệu, API/thiết bị và bằng chứng

### 5.1. Tách riêng vấn đề dữ liệu khỏi lỗi hiểu ngữ cảnh
- **Dữ liệu chưa duyệt (`humanApproved=false`):** Toàn bộ 40 thủ tục × 4 trường trong `publicCatalogFacts.ts` đang chưa ký duyệt ở Giai đoạn 2b (nên `CLARIFY` và offline trả trường hợp (c) + nút `Kiểm tra nguồn công bố`). Cần hoàn thành bảng duyệt có ký xác nhận mới chuyển sang Prompt 3.
- **Chất lượng dữ liệu RAG hiện có trên DB (quan sát từ API thật):**
  - `TTHC-CT-01` (Chứng thực bản sao): Chunk RAG trong DB ghi nhận cơ quan có thẩm quyền là `"Bộ Ngoại giao"` / `"CQĐD"` (mã cũ `1.001606`) thay vì UBND cấp xã (`2.000815`).
  - `TTHC-HT-02` (Kết hôn): Chunk trích xuất có tới `"27 mục giấy tờ"` chưa chuẩn hóa độ dài và hiển thị chưa phân biệt miễn phí trong nước ở mọi nhánh câu hỏi.
  - `TTHC-HT-13` (Khai tử): Khi hỏi nối tiếp `"Nộp hồ sơ ở đâu?"`, backend RAG trả nhầm `TTHC-CR-01` (nhưng lớp hiển thị đã phát hiện lệch thủ tục và chặn trung thực).
  - Câu ngắn không lịch sử (`"vậy mất mấy ngày?"`, `"Cần giấy tờ gì?"` trong `LIVE-07`/`LIVE-08`): Backend matcher tự match vào `TTHC-HT-01` / `TTHC-HT-02` ngay cả khi client đã xóa chủ đề và gửi `history: []`.

### 5.2. Thông số API cô lập, thiết bị & lệnh đã chạy
- **Stack Docker cô lập (đã dọn sạch toàn bộ sau khi chạy):**
  - `verifyContainer`: `smartward-bench-api-p2bmxopfss1` trên mạng riêng `smartward-bench-net-p2bmxopfss1`, bind `127.0.0.1:18096`.
  - Docker Image ID: `sha256:f6cf691eebef3e8e1702104cbadc294fb4d82ba2fa5fa498204aeb5940f17f79`.
  - Backend JAR SHA-256 (`/app/app.jar`): `CF9C7F64AE83C938E52588205FC9597DDC9EC917C72BB583AB0A2B68742C1114`.
  - Trạng thái reset cache: Container Redis tạm mới hoàn toàn (`redis:7.2.5-alpine`), `DBSIZE = 0` trước lượt đo (cold 100%, không dùng hay flush `smartward-redis` lõi). `ragIndex.status = READY`, `activeModel = bkai_pho_bert_ft_v1`, `syncedChunks = 101`, `failedChunks = 0`.
  - Biến cấu hình: `SMARTWARD_CHAT_LLM_ANSWER_ENABLED=false`, `SMARTWARD_AGENT_LLM_PLANNER_ENABLED=false`.
- **Thiết bị vật lý:** **Chưa thử thiết bị thật** (cần Khánh test thao tác kéo/cuộn thực tế trên iPhone/Android sau bước này).
- **Lệnh kiểm thử đã chạy (100% PASS):**
  - `node E:\SmartWardAI\scripts\check-circular-imports.mjs` → `0` cycles.
  - `node E:\SmartWardAI\scripts\sync-shared-catalogs.mjs --check` → `[IN_SYNC]` (`40/40`).
  - Mobile (`E:\SmartWardAI\mobile`): `cmd /c npm run typecheck` (exit 0) & `cmd /c npm test` (**33/33 file, 205/205 ca pass**).
  - Web (`E:\SmartWardAI\frontend`): `answerFirstMatrix.test.ts`, `directAnswers.test.ts`, `chatContextFrame.test.ts` (`11/11`), `chatIntentParser.test.ts`, `test_direct_answers_catalog_overlap.mjs` (**88/88**), `test_direct_answers_integrity.mjs` (**44/44**), `npm run build` (`tsc -b && vite build`), `node scripts/test_direct_answers_e2e.mjs` (**5/5** nhóm Playwright), `CI_FRONTEND_ONLY=true npm run test:all` (**13/13 suites**, gồm `QA-3.7` **7/7**).
- **Đường dẫn tệp bằng chứng & báo cáo:**
  - Ma trận dev: [phase2b-dev-matrix.json](file:///e:/SmartWardAI/docs/testing/answer-first/phase2b-dev-matrix.json)
  - Baseline trước sửa (`df780f7`): [phase2b-baseline-df780f7.json](file:///e:/SmartWardAI/docs/testing/answer-first/phase2b-baseline-df780f7.json)
  - Kết quả sau sửa: [phase2b-after-results.json](file:///e:/SmartWardAI/docs/testing/answer-first/phase2b-after-results.json)
  - Bằng chứng API cô lập & Playwright live: [phase2b-live-api-evidence.json](file:///e:/SmartWardAI/docs/testing/answer-first/phase2b-live-api-evidence.json)
  - Runner đánh giá: [eval_phase2b_intent_topic.mjs](file:///e:/SmartWardAI/frontend/scripts/eval_phase2b_intent_topic.mjs)
  - Báo cáo chi tiết: [phase2b-report.md](file:///e:/SmartWardAI/docs/testing/answer-first/phase2b-report.md)
