# API 02 — Bug Report

Nguồn đối chiếu: sheet `API02` trong `test-cases/HW06-Test-Cases.xlsx`; `specs/api_specification.md`; `eshop-sut/README.md`; implementation `eshop-sut/backend/server.js`; Newman report chính thức `reports/api02-20261205T155449764Z/`. Phần Actual Result chỉ nêu dữ liệu có trong Excel hoặc bằng chứng thực thi. Các case BLOCKED không được báo cáo là bug.

## BUG-API02-001 — User có thể hủy đơn hàng đang shipping

- **Severity:** Medium (đề xuất)
- - **GitHub Issue:** [#4 — BUG-API02-001](https://github.com/vinhuytran0810-cell/HW06-API-Testing/issues/4)
- **Related Requirement:** FR-10 (`eshop-sut/README.md`): User không được tự hủy đơn ở trạng thái `shipping`; các chuyển đổi không hợp lệ phải bị từ chối.
- **Test Case IDs:** TC-API02-003, TC-API02-039.
- **Preconditions:** O1 thuộc U1, đã xác minh `status=shipping`; U1 có JWT hợp lệ. Với TC-API02-039, Admin có JWT hợp lệ cho bước B.
- **Steps to Reproduce:**
  1. Xác minh O1 thuộc U1 và đang ở trạng thái `shipping`.
  2. Dùng JWT hợp lệ của U1 gửi `PUT /api/orders/{id}/cancel`.
  3. Ghi nhận response và đọc lại O1.
  4. TC-API02-039: nếu bước A làm mất tiền điều kiện `shipping`, không thực hiện bước B; ghi nhận checkpoint bị chặn.
- **Expected Result:** Request hủy từ User bị từ chối; O1 giữ trạng thái `shipping`. FR-10 không quy định một HTTP status cụ thể.
- **Actual Result:** TC-API02-003 và TC-API02-039 đều FAIL; Excel ghi `responseCode=200`. Newman ghi assertion tương ứng “invalid transition changed state or was not rejected” và “A changed state or was not rejected”. Checkpoint đọc lại đạt, nhưng HTML report không hiển thị giá trị `status` sau PUT; vì vậy không khẳng định giá trị trạng thái cuối dựa riêng vào report. Ở TC-API02-039, bước B không được thực thi vì tiền điều kiện bị phá vỡ.
- **Root Cause:** Đã xác minh trong `eshop-sut/backend/server.js`, handler `PUT /api/orders/:id/cancel`: guard chỉ từ chối `delivered` và `canceled`; `shipping` đi tiếp tới `UPDATE orders SET status = 'canceled'`. Điều này mâu thuẫn với FR-10. Đây là hành vi trong source; report runtime không ghi giá trị status sau request.
- **Evidence:**
  - [TC-API02-003 — single](../reports/api02-20261205T155449764Z/TC-API02-003-single.html)
  - [TC-API02-039 — single](../reports/api02-20261205T155449764Z/TC-API02-039-single.html)

## BUG-API01-003 — Incorrect Authorization scheme validation — bổ sung phạm vi API02

- **Severity:** Low
- **GitHub Issue:** [#3 — BUG-API01-003](https://github.com/vinhuytran0810-cell/HW06-API-Testing/issues/3)
- **Related Requirement:** `specs/api_specification.md` §2 yêu cầu `Authorization: Bearer <token>`; SEC-02 (`eshop-sut/README.md`) yêu cầu JWT hợp lệ cho API bảo mật.
- **Test Case IDs:** TC-API02-019 — `scheme-basic`, `scheme-token`.
- **Preconditions:** O1 thuộc U1 và đang `pending`; có JWT hợp lệ của U1. Mỗi variant dùng cùng JWT hợp lệ nhưng scheme tương ứng là `Basic` hoặc `Token`.
- **Steps to Reproduce:**
  1. Đặt lại O1 về `pending` và xác nhận trạng thái trước request.
  2. Gửi `PUT /api/orders/{id}/cancel` bằng `Authorization: Basic <JWT hợp lệ>`.
  3. Reset O1 về `pending`, rồi gửi lại bằng `Authorization: Token <JWT hợp lệ>`.
  4. Đọc lại đơn sau từng variant.
- **Expected Result:** Cả hai request dùng scheme không phải `Bearer` bị chặn; O1 không đổi. Không áp đặt HTTP status cụ thể.
- **Actual Result:** Cả `scheme-basic` và `scheme-token` đều FAIL; Excel và summary ghi `responseCode=200`. Checkpoint đọc lại PASS, nhưng assertion kết hợp “credential bị từ chối và đơn không đổi” FAIL. Report không cung cấp thêm chi tiết để kết luận đơn có đổi trạng thái hay không.
- **Root Cause:** Đã xác minh nguyên nhân trùng với BUG-API01-003: API01 và API02 cùng dùng middleware `authenticateToken` trong `eshop-sut/backend/server.js`. Middleware lấy phần thứ hai sau dấu cách từ `Authorization`, xác minh JWT nhưng không kiểm tra scheme đầu tiên có phải `Bearer` hay không. Vì vậy các token hợp lệ gửi với scheme `Basic` và `Token` vẫn được xác minh. Đây là cùng nguyên nhân nguồn với GitHub Issue #3; không tạo issue mới.
- **Evidence:**
  - [TC-API02-019 — scheme-basic](../reports/api02-20261205T155449764Z/TC-API02-019-scheme-basic.html)
  - [TC-API02-019 — scheme-token](../reports/api02-20261205T155449764Z/TC-API02-019-scheme-token.html)
