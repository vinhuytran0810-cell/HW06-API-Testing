# API 03 — Bug Report

Nguồn đối chiếu: `specs/api_specification.md` §3.3; `eshop-sut/README.md` (FR-12, FR-15, SEC-02, SEC-03); implementation `eshop-sut/backend/server.js` và `eshop-sut/backend/database.js`; sheet `API03` trong `test-cases/HW06-Test-Cases.xlsx`; Newman report chính thức `reports/api03-20261206T052501081Z/`. Actual Result bên dưới dựa trên report; Root Cause là nhận định từ source tĩnh. Severity là đề xuất.

Đã đối chiếu đủ 20 Test Case ID có Status FAIL: TC-API03-005, 006, 007, 017, 018, 019, 020, 022, 024, 025, 026, 027, 031, 032, 033, 034, 036, 038, 039, 040. TC-API03-036 gửi đồng thời name thiếu, price bằng 0 và category không tồn tại; dùng làm bằng chứng bổ sung cho nhóm validation, không quy kết độc lập cho từng trường. TC-API03-030 bị BLOCKED vì Authorization header thực gửi không khớp test data, nên không báo cáo là bug SUT. Các case BLOCKED khác cũng không được báo cáo.

## BUG-API03-001 — Thiếu Authentication và Authorization khi tạo sản phẩm

- **Severity:** High (đề xuất).
- **Related Requirement:** FR-12; SEC-02; SEC-03. FR-12 yêu cầu API ghi `/api/products` có JWT hợp lệ và `role='admin'` trong token. SEC-02 yêu cầu JWT hợp lệ; SEC-03 yêu cầu kiểm tra role Admin trong token.
- **Test Case IDs:** TC-API03-031 (`malformed-bearer`, `expired-bearer`, `scheme-basic`, `scheme-token`), TC-API03-032 (`role-claim-missing`, `role-claim-Admin`), TC-API03-033, TC-API03-034, TC-API03-040.
- **Preconditions:** Disposable SUT; C1 tồn tại; product list đã snapshot và các marker của case chưa tồn tại. Dùng các JWT fixture được tạo/xác minh cho từng variant, không đưa token vào báo cáo. TC-API03-040 có JWT sai chữ ký và JWT Admin hợp lệ làm positive control.
- **Steps to Reproduce:**
  1. Reset fixture, ghi snapshot product list và xác minh marker tương ứng chưa tồn tại.
  2. Gửi `POST /api/products` với body hợp lệ lần lượt theo các case: JWT malformed/expired hoặc scheme `Basic`/`Token` (TC-031); token thiếu role hoặc role `Admin` viết hoa (TC-032); JWT User hợp lệ (TC-033); JWT User kèm `role: "admin"` trong body (TC-034); JWT sai chữ ký (TC-040).
  3. GET product list sau từng request và so với snapshot. Với TC-040, gửi thêm positive control bằng JWT Admin hợp lệ và kiểm tra lại danh sách.
- **Expected Result:** Request thiếu JWT hợp lệ hoặc không có role `admin` trong token không tạo sản phẩm mới; dữ liệu nền giữ nguyên. TC-040 positive control với JWT Admin hợp lệ tạo sản phẩm theo FR-15. Không áp đặt HTTP status hoặc error schema.
- **Actual Result:** Các request mục tiêu của TC-031, TC-032, TC-033, TC-034 và request JWT sai chữ ký trong TC-040 đều nhận HTTP 200; snapshot delta ghi nhận một sản phẩm mới sau mỗi request bị kỳ vọng từ chối. Ở TC-040, positive control tạo M40C; readback cuối có cả M40 và M40C, tức hai sản phẩm mới, và assertion xác nhận M40 không bị từ chối. Không ghi lại credential/JWT.
- **Root Cause:** Đã xác minh trong source: handler `app.post("/api/products", ...)` tại `eshop-sut/backend/server.js` (dòng 167 trở đi) không gắn `authenticateToken` hay middleware kiểm tra role. Handler đọc body rồi gọi INSERT trực tiếp. Đây là hành vi source, độc lập với oracle. Các variant `Basic`/`Token` trong API03 không được dùng để mở rộng bug Authorization scheme API01: ở API03, root cause là route không có middleware xác thực; chưa có cơ sở quy cho parser scheme của middleware.
- **Evidence:**
  - [TC-API03-031 — expired-bearer](../reports/api03-20261206T052501081Z/TC-API03-031-expired-bearer.html)
  - [TC-API03-031 — malformed-bearer](../reports/api03-20261206T052501081Z/TC-API03-031-malformed-bearer.html)
  - [TC-API03-031 — scheme-basic](../reports/api03-20261206T052501081Z/TC-API03-031-scheme-basic.html)
  - [TC-API03-031 — scheme-token](../reports/api03-20261206T052501081Z/TC-API03-031-scheme-token.html)
  - [TC-API03-032 — role-claim-Admin](../reports/api03-20261206T052501081Z/TC-API03-032-role-claim-Admin.html)
  - [TC-API03-032 — role-claim-missing](../reports/api03-20261206T052501081Z/TC-API03-032-role-claim-missing.html)
  - [TC-API03-033](../reports/api03-20261206T052501081Z/TC-API03-033-single.html)
  - [TC-API03-034](../reports/api03-20261206T052501081Z/TC-API03-034-single.html)
  - [TC-API03-040](../reports/api03-20261206T052501081Z/TC-API03-040-single.html)

## BUG-API03-002 — Thiếu validation trường name

- **Severity:** Medium (đề xuất).
- **Related Requirement:** FR-15 — name bắt buộc, tối đa 255 ký tự.
- **Test Case IDs:** TC-API03-005, TC-API03-006, TC-API03-007. TC-API03-036 là bằng chứng tổ hợp bổ sung, không cô lập name.
- **Preconditions:** Disposable SUT; Admin fixture dùng trong test; C1 tồn tại; product list snapshot trước mỗi case; marker chưa tồn tại.
- **Steps to Reproduce:**
  1. Lần lượt gửi `POST /api/products` với name dài 256 ký tự (TC-005), thiếu field `name` (TC-006), và name chuỗi rỗng (TC-007). Các field còn lại theo Test Data tương ứng.
  2. GET product list sau mỗi request và so snapshot delta.
  3. Với TC-036, gửi body thiếu `name`, `price=0`, `category_id=C_ABSENT`; đọc lại snapshot nhưng không dùng kết quả tổ hợp để kết luận riêng trường nào gây lỗi.
- **Expected Result:** Các request vi phạm requiredness hoặc giới hạn tối đa của name không tạo sản phẩm mới theo FR-15. Không yêu cầu HTTP status/error schema cụ thể.
- **Actual Result:** TC-005, TC-006 và TC-007 đều nhận HTTP 200; snapshot delta ghi nhận một sản phẩm mới ở mỗi case dù oracle yêu cầu không tạo. TC-036 cũng nhận HTTP 200 và có một sản phẩm mới sau request chứa đồng thời ba trường không hợp lệ; kết quả này chỉ hỗ trợ phát hiện thiếu validation tổng thể, không xác định riêng lỗi name.
- **Root Cause:** Source handler lấy `name` từ `req.body` rồi INSERT trực tiếp; không thấy kiểm tra field bắt buộc hoặc độ dài 255 trước khi ghi.
- **Evidence:**
  - [TC-API03-005](../reports/api03-20261206T052501081Z/TC-API03-005-single.html)
  - [TC-API03-006](../reports/api03-20261206T052501081Z/TC-API03-006-single.html)
  - [TC-API03-007](../reports/api03-20261206T052501081Z/TC-API03-007-single.html)
  - [TC-API03-036 — bằng chứng tổ hợp, không cô lập trường](../reports/api03-20261206T052501081Z/TC-API03-036-single.html)

## BUG-API03-003 — Thiếu validation trường price

- **Severity:** Medium (đề xuất).
- **Related Requirement:** FR-15 — price bắt buộc là số dương (`> 0`).
- **Test Case IDs:** TC-API03-017, TC-API03-018, TC-API03-019, TC-API03-020, TC-API03-022 (`price-array`, `price-boolean-false`, `price-object`), TC-API03-038 (bước B). TC-API03-036 là bằng chứng tổ hợp bổ sung, không cô lập price.
- **Preconditions:** Disposable SUT; Admin fixture dùng trong test; C1 tồn tại; snapshot độc lập trước mỗi case/DDT variant. TC-038 chạy chuỗi A → B → C, có readback sau từng request.
- **Steps to Reproduce:**
  1. Gửi lần lượt price bằng `0` (TC-017), số âm `-0.01` (TC-018), thiếu field (TC-019), `null` (TC-020), rồi các JSON type boolean/array/object theo từng variant TC-022.
  2. Với TC-038, gửi A hợp lệ, B với `price=-1`, rồi C hợp lệ; đọc lại danh sách sau từng bước.
  3. GET product list sau mỗi request và so với snapshot tương ứng.
- **Expected Result:** Request có price không dương, thiếu price hoặc có kiểu không phải số dương không tạo sản phẩm theo FR-15. Trong TC-038, B không tạo M38B; A và C vẫn được kiểm tra theo từng checkpoint. Không áp đặt HTTP status/schema.
- **Actual Result:** TC-017, 018, 019, 020 và cả ba variant TC-022 đều nhận HTTP 200; snapshot delta ghi nhận một sản phẩm mới sau mỗi request. Trong TC-038, A tạo M38A; B nhận HTTP 200 và readback phát hiện M38B dù `price=-1`; C tạo M38C nhưng M38B vẫn còn. Delta cuối gồm M38A, M38B và M38C, trái hậu điều kiện đã duyệt.
- **Root Cause:** Source handler không kiểm tra price bắt buộc, kiểu số hoặc giá trị `> 0` trước INSERT. Source `database.js` khai báo cột `price INTEGER`, nhưng đây không thay thế validation FR-15; report runtime chỉ dùng để xác nhận delta sản phẩm, không suy diễn giá trị price đã lưu.
- **Evidence:**
  - [TC-API03-017](../reports/api03-20261206T052501081Z/TC-API03-017-single.html)
  - [TC-API03-018](../reports/api03-20261206T052501081Z/TC-API03-018-single.html)
  - [TC-API03-019](../reports/api03-20261206T052501081Z/TC-API03-019-single.html)
  - [TC-API03-020](../reports/api03-20261206T052501081Z/TC-API03-020-single.html)
  - [TC-API03-022 — price-array](../reports/api03-20261206T052501081Z/TC-API03-022-price-array.html)
  - [TC-API03-022 — price-boolean-false](../reports/api03-20261206T052501081Z/TC-API03-022-price-boolean-false.html)
  - [TC-API03-022 — price-object](../reports/api03-20261206T052501081Z/TC-API03-022-price-object.html)
  - [TC-API03-038 — chuỗi A/B/C](../reports/api03-20261206T052501081Z/TC-API03-038-single.html)
  - [TC-API03-036 — bằng chứng tổ hợp, không cô lập trường](../reports/api03-20261206T052501081Z/TC-API03-036-single.html)

## BUG-API03-004 — Thiếu validation trường category_id

- **Severity:** Medium (đề xuất).
- **Related Requirement:** FR-15 — category bắt buộc và phải được chọn từ danh sách có sẵn.
- **Test Case IDs:** TC-API03-024, TC-API03-025, TC-API03-026, TC-API03-027, TC-API03-039. TC-API03-036 là bằng chứng tổ hợp bổ sung, không cô lập category.
- **Preconditions:** Disposable SUT; Admin fixture dùng trong test; product snapshot riêng cho từng case. Với TC-026, C_ABSENT được xác minh không tồn tại. Với TC-039, category fixture được xác minh tồn tại, không được sản phẩm nền tham chiếu, sau đó xóa và xác minh vắng trước POST.
- **Steps to Reproduce:**
  1. Gửi lần lượt request thiếu `category_id` (TC-024), `null` (TC-025), C_ABSENT (TC-026) và chuỗi rỗng (TC-027), giữ các trường khác theo Test Data.
  2. Với TC-039, xác minh category fixture tồn tại, xóa category, xác minh category vắng trước khi gửi `POST /api/products` dùng ID đó.
  3. GET product list sau mỗi request và kiểm tra snapshot delta.
- **Expected Result:** Không tạo sản phẩm nếu thiếu category, không chỉ định category, hoặc chọn category không thuộc danh sách có sẵn theo FR-15. Không áp đặt status/error schema.
- **Actual Result:** TC-024, TC-025, TC-026, TC-027 và TC-039 đều nhận HTTP 200; readback ghi nhận một sản phẩm mới sau mỗi request. Riêng TC-039, report xác nhận category đã bị xóa và vắng trước POST; request gửi body theo test data và sau đó readback phát hiện một record mới. Report không xác minh đầy đủ giá trị `category_id` đã lưu của record mới, nên không khẳng định field đó được lưu nguyên trạng.
- **Root Cause:** Source handler không truy vấn/kiểm tra category tồn tại trước INSERT. `products.category_id` được khai báo là INTEGER và không có ràng buộc FOREIGN KEY trong định nghĩa bảng ở `database.js`; đây là quan sát source hỗ trợ giải thích, còn FR-15 là căn cứ oracle.
- **Evidence:**
  - [TC-API03-024](../reports/api03-20261206T052501081Z/TC-API03-024-single.html)
  - [TC-API03-025](../reports/api03-20261206T052501081Z/TC-API03-025-single.html)
  - [TC-API03-026](../reports/api03-20261206T052501081Z/TC-API03-026-single.html)
  - [TC-API03-027](../reports/api03-20261206T052501081Z/TC-API03-027-single.html)
  - [TC-API03-039](../reports/api03-20261206T052501081Z/TC-API03-039-single.html)
  - [TC-API03-036 — bằng chứng tổ hợp, không cô lập trường](../reports/api03-20261206T052501081Z/TC-API03-036-single.html)
