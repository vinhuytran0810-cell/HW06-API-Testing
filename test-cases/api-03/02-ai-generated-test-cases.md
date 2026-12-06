# API 03 — AI-generated Test Cases (bản gốc)

- **API:** `POST /api/products` — Pool C — FR-15.
- **MSSV:** `23120274`.
- **Trạng thái:** AI-generated trước Human Audit/Execute; đây là test design, không phải kết quả kiểm thử.
- **Quy ước chung:** Mọi request mục tiêu và hỗ trợ, gồm category setup, `GET` readback, UI-generated backend call nếu có, và cleanup, phải có `X-Student-Id: 23120274`. `H(Admin)`, `H(U1)` là Authorization Bearer JWT fixture, không phải credential thật. `C1`, `C2` là ID category đã xác minh tồn tại. `Mnn` là tên marker duy nhất của case/variant. Chỉ dùng disposable SUT; snapshot product list trước mỗi lượt; cleanup chỉ record do lượt đó tạo.
- **Ký hiệu oracle:** **XĐ** = hậu điều kiện chính có căn cứ, chi tiết HTTP có thể TBD; **TBD** = thiếu đặc tả cho mục tiêu/variant. Không tự đặt HTTP status, response schema hay rule cho `description`/`imageUrl`.
- **Readback:** Dùng `GET /api/products` với `X-Student-Id: 23120274`; đối chiếu snapshot và marker. Nếu endpoint không cung cấp field cần thiết thì checkpoint tương ứng TBD, không suy diễn từ response chưa được đặc tả.

## Nhóm A — Tạo sản phẩm và name

### TC-API03-001 — Admin tạo sản phẩm với các trường mẫu hợp lệ

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API03-001 |
| Requirement / Technique | FR-12, FR-15; positive domain; state/data integrity |
| Mục tiêu | Xác minh Admin tạo được một sản phẩm với name, price dương và category có sẵn. |
| Tiền điều kiện | Disposable SUT; `H(Admin)` hợp lệ, role trong token là `admin`; C1 tồn tại; đã snapshot danh sách sản phẩm. |
| Test Data | `name=M01`; `price=100000`; `description=D01`; `imageUrl=https://example.invalid/p01.png`; `category_id=C1`; `Authorization: Bearer H(Admin)`; `X-Student-Id: 23120274`. |
| Các bước | 1. GET `/api/products` và lưu snapshot. 2. POST `/api/products` với JSON trên. 3. GET lại danh sách; tìm `M01`, đối chiếu name/price/category và snapshot sản phẩm nền. 4. Cleanup đúng record mới và xác minh đã xóa. |
| Expected Result | Một record mới có name `M01`, price `100000`, category C1 được quan sát; sản phẩm nền không đổi. HTTP status/body/schema TBD. |
| Mức độ oracle | XĐ |

### TC-API03-002 — Name ở độ dài tối thiểu một ký tự

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API03-002 |
| Requirement / Technique | FR-15; name domain; BVA lower representative |
| Mục tiêu | Xác minh name một ký tự đáp ứng required và giới hạn tối đa 255. |
| Tiền điều kiện | Admin hợp lệ; C1 tồn tại; snapshot độc lập. |
| Test Data | `name="A"`; price `1`; description/imageUrl hợp lệ theo body mẫu; C1; headers chung. |
| Các bước | 1. Snapshot GET list. 2. POST sản phẩm. 3. Readback, đối chiếu `name="A"` và các field FR-15. 4. Cleanup record mới. |
| Expected Result | Sản phẩm mới được tạo với name `A`; không có sản phẩm nền thay đổi. HTTP/schema TBD. |
| Mức độ oracle | XĐ |

### TC-API03-003 — Name dài 254 ký tự

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API03-003 |
| Requirement / Technique | FR-15; name partition; BVA dưới max |
| Mục tiêu | Kiểm tra giá trị ngay dưới giới hạn tối đa name. |
| Tiền điều kiện | Admin hợp lệ; C1 tồn tại; snapshot độc lập. |
| Test Data | `name` gồm đúng 254 ký tự ASCII `A`; price `1`; description/imageUrl hợp lệ; C1; headers chung. |
| Các bước | 1. Tạo body và xác minh trước khi gửi rằng name có 254 ký tự ASCII. 2. POST. 3. Readback xác minh record/name; 4. Cleanup. |
| Expected Result | Name không vượt max 255 nên sản phẩm được tạo; product nền không đổi. Response contract TBD. |
| Mức độ oracle | XĐ |

### TC-API03-004 — Name đúng giới hạn 255 ký tự

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API03-004 |
| Requirement / Technique | FR-15; BVA tại max name |
| Mục tiêu | Xác minh chấp nhận name đúng giới hạn tối đa. |
| Tiền điều kiện | Admin hợp lệ; C1 tồn tại; snapshot độc lập. |
| Test Data | `name` gồm đúng 255 ký tự ASCII `B`; price `1`; description/imageUrl hợp lệ; C1; headers chung. |
| Các bước | 1. Xác minh name có 255 ký tự ASCII. 2. POST. 3. Readback name và trường nghiệp vụ; 4. Cleanup. |
| Expected Result | Name tại giới hạn được chấp nhận, sản phẩm xuất hiện; dữ liệu nền không đổi. HTTP/schema TBD. |
| Mức độ oracle | XĐ |

### TC-API03-005 — Name vượt giới hạn 255 ký tự

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API03-005 |
| Requirement / Technique | FR-15; invalid partition; BVA trên max |
| Mục tiêu | Xác minh name 256 ký tự không tạo sản phẩm trái FR-15. |
| Tiền điều kiện | Admin hợp lệ; C1 tồn tại; snapshot độc lập. |
| Test Data | `name` gồm đúng 256 ký tự ASCII `C`; price `1`; C1; marker `M05`; headers chung. |
| Các bước | 1. Xác minh name dài 256 ký tự. 2. POST. 3. GET list và xác minh marker không xuất hiện, sản phẩm nền không đổi. |
| Expected Result | Không tạo sản phẩm có name vượt 255 ký tự; response status/error schema TBD. |
| Mức độ oracle | XĐ |

### TC-API03-006 — Thiếu name

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API03-006 |
| Requirement / Technique | FR-15; required field partition; data integrity |
| Mục tiêu | Xác minh request thiếu trường bắt buộc name không tạo sản phẩm. |
| Tiền điều kiện | Admin hợp lệ; C1 tồn tại; snapshot độc lập. |
| Test Data | JSON không có `name`; `price=1`, `category_id=C1`; marker chỉ dùng trong snapshot, không gửi; headers chung. |
| Các bước | 1. Snapshot product list. 2. POST body thiếu name. 3. GET list và so sánh không có record mới ngoài snapshot. |
| Expected Result | Request không tạo sản phẩm vì thiếu name bắt buộc. HTTP/error schema TBD. |
| Mức độ oracle | XĐ |

### TC-API03-007 — Name là chuỗi rỗng

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API03-007 |
| Requirement / Technique | FR-15; empty-value partition |
| Mục tiêu | Xác minh chuỗi rỗng không đáp ứng name bắt buộc. |
| Tiền điều kiện | Admin hợp lệ; C1 tồn tại; snapshot độc lập. |
| Test Data | `name=""`; price `1`; C1; headers chung. |
| Các bước | 1. Snapshot list. 2. POST body có name rỗng. 3. GET list; xác minh không có record mới và sản phẩm nền không đổi. |
| Expected Result | Không tạo sản phẩm thiếu tên có giá trị. Error code/message TBD. |
| Mức độ oracle | XĐ |

### TC-API03-008 — Name là null

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API03-008 |
| Requirement / Technique | FR-15; nullability probe |
| Mục tiêu | Ghi nhận cách endpoint xử lý name null khi trường được nêu là bắt buộc. |
| Tiền điều kiện | Admin hợp lệ; C1 tồn tại; snapshot độc lập. |
| Test Data | JSON `name: null`; price `1`; C1; headers chung. |
| Các bước | 1. Snapshot list. 2. POST raw JSON có name null. 3. Readback và lưu response/side effect, không suy đoán schema lỗi. |
| Expected Result | FR-15 nói name bắt buộc nhưng không định nghĩa riêng null semantics; chưa kết luận accept/reject. Ghi nhận có/không có sản phẩm và đánh dấu TBD cho policy null. |
| Mức độ oracle | TBD |

### TC-API03-009 — Name chỉ gồm khoảng trắng

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API03-009 |
| Requirement / Technique | FR-15; whitespace boundary probe |
| Mục tiêu | Làm rõ name whitespace-only được coi là tên hay rỗng sau trim. |
| Tiền điều kiện | Admin hợp lệ; C1 tồn tại; snapshot độc lập. |
| Test Data | `name="   "` (3 dấu cách); price `1`; C1; headers chung. |
| Các bước | 1. Snapshot. 2. POST giữ nguyên ba dấu cách. 3. Readback; lưu giá trị thực tế nếu có; cleanup nếu tạo. |
| Expected Result | FR-15 không nêu trimming/whitespace rule; accept/reject và chuẩn hóa đều TBD. Không kết luận PASS/FAIL theo giả định. |
| Mức độ oracle | TBD |

### TC-API03-010 — Name Unicode/Vietnamese trong giới hạn

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API03-010 |
| Requirement / Technique | FR-15; name valid-domain; data integrity |
| Mục tiêu | Xác minh tên tiếng Việt ngắn, không vượt giới hạn nhìn thấy, được lưu và đọc lại. |
| Tiền điều kiện | Admin hợp lệ; C1 tồn tại; snapshot độc lập. |
| Test Data | `name="Áo khoác mùa đông M10"`; price `1`; C1; headers chung. |
| Các bước | 1. Snapshot. 2. POST JSON UTF-8. 3. GET list và so sánh tên Unicode cùng price/category. 4. Cleanup. |
| Expected Result | Một sản phẩm mới mang đúng tên được gửi; product nền không đổi. Giá trị ngắn hơn giới hạn theo các cách đếm thông thường; không dùng case này để chốt quy tắc đếm Unicode tại biên. |
| Mức độ oracle | XĐ |

### TC-API03-011 — Markup trong name được hiển thị an toàn

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API03-011 |
| Requirement / Technique | FR-15; SEC-04; stored-data/UI security checkpoint |
| Mục tiêu | Tạo tên chứa markup rồi kiểm tra UI không diễn giải dữ liệu thành HTML. |
| Tiền điều kiện | Admin hợp lệ; C1 tồn tại; có UI test surface và cách quan sát an toàn; mọi backend request do UI/client phát sinh phải có `X-Student-Id: 23120274`. |
| Test Data | `name="<b>API03-M11</b>"`; price `1`; C1; headers chung cho POST/readback. |
| Các bước | 1. Snapshot. 2. POST sản phẩm. 3. Readback API xác nhận record. 4. Mở trang hiển thị sản phẩm bằng UI harness tuân thủ header; xác minh tên hiển thị như text, không render thành markup. 5. Cleanup đúng record. |
| Expected Result | FR-15 không cấm ký tự markup trong tên; sản phẩm được tạo nếu các rule khác hợp lệ. Khi được render, dữ liệu phải escape theo SEC-04. Nếu không thể quan sát UI hoặc bảo đảm header cho request phát sinh, checkpoint SEC-04 TBD/BLOCKED. |
| Mức độ oracle | XĐ cho create; bằng chứng SEC-04 cần UI |

### TC-API03-012 — Chuỗi SQL-like trong name không tác động record khác

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API03-012 |
| Requirement / Technique | FR-15; SEC-05; injection-like data; side-effect check |
| Mục tiêu | Kiểm tra chuỗi SQL-like được xử lý như dữ liệu và không làm thay đổi sản phẩm nền. |
| Tiền điều kiện | Admin hợp lệ; C1 tồn tại; đã snapshot IDs/fields sản phẩm nền; disposable DB. |
| Test Data | `name="Gadget' OR '1'='1"`; price `1`; C1; headers chung. |
| Các bước | 1. Snapshot toàn bộ product list/IDs cần đối chiếu. 2. POST chuỗi SQL-like. 3. GET list; kiểm tra marker/name nếu được lưu và so sánh các sản phẩm nền. 4. Cleanup sản phẩm mới nếu có. |
| Expected Result | FR-15 không cấm chuỗi này; thao tác tạo không được sửa/xóa record nền ngoài mục tiêu. Exact database mechanism không kết luận chỉ từ black-box; parameterized-query proof cần source/query evidence. HTTP/schema TBD. |
| Mức độ oracle | XĐ cho side effect; SEC-05 mechanism cần bằng chứng bổ sung |

## Nhóm B — Field ngoài ràng buộc FR-15

### TC-API03-013 — Khảo sát các biến thể `description`

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API03-013 |
| Requirement / Technique | API Spec §3.3; request-domain probe; DDT |
| Mục tiêu | Ghi nhận cách xử lý description khi field này có trong mẫu nhưng không có rule FR-15. |
| Tiền điều kiện | Admin hợp lệ; C1 tồn tại; reset/snapshot riêng cho mỗi variant. |
| Test Data | DDT, các request khác hợp lệ: `description-omitted` (không gửi field), `description-null`, `description-number` (`7`), `description-array` (`[]`); headers chung. |
| Các bước | 1. Với từng variant, reset và snapshot. 2. Gửi POST với đúng biến thể description. 3. GET list, ghi nhận record/giá trị thực tế. 4. Cleanup record mới nếu có. |
| Expected Result | FR-15 và body example không xác định requiredness, type hay nullability của description. Ghi nhận quan sát; không yêu cầu accept/reject/normalization cụ thể. |
| Mức độ oracle | TBD |

### TC-API03-014 — Khảo sát các biến thể `imageUrl`

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API03-014 |
| Requirement / Technique | API Spec §3.3; input-domain probe; DDT |
| Mục tiêu | Ghi nhận cách xử lý imageUrl khi tài liệu không nêu validation rule. |
| Tiền điều kiện | Admin hợp lệ; C1 tồn tại; reset/snapshot riêng cho từng variant. |
| Test Data | DDT, các request khác hợp lệ: `imageUrl-omitted`, `imageUrl-null`, `imageUrl-number` (`5`), `imageUrl-malformed` (`"not-a-url"`); headers chung. |
| Các bước | 1. Reset/snapshot. 2. POST từng variant. 3. GET list và ghi nhận record/value. 4. Cleanup nếu tạo. |
| Expected Result | Không có requirement về field optionality, type hoặc URL format; accept/reject và persistence TBD. Không đặt quy tắc URL. |
| Mức độ oracle | TBD |

## Nhóm C — `price`

### TC-API03-015 — Giá dương nhỏ dạng thập phân

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API03-015 |
| Requirement / Technique | FR-15; positive number partition |
| Mục tiêu | Xác minh số thập phân dương đáp ứng điều kiện `price > 0`. |
| Tiền điều kiện | Admin hợp lệ; C1 tồn tại; snapshot độc lập. |
| Test Data | `name=M15`; `price=0.01` kiểu JSON number; C1; headers chung. |
| Các bước | 1. Snapshot. 2. POST giữ price là JSON number. 3. GET list, kiểm tra record/giá trị quan sát được. 4. Cleanup. |
| Expected Result | `0.01` là số dương theo FR-15 nên sản phẩm được tạo; không áp đặt precision/format lưu trữ hoặc schema response chưa đặc tả. |
| Mức độ oracle | XĐ |

### TC-API03-016 — Giá nguyên dương

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API03-016 |
| Requirement / Technique | FR-15; positive-domain representative |
| Mục tiêu | Xác minh giá nguyên dương được chấp nhận. |
| Tiền điều kiện | Admin hợp lệ; C1 tồn tại; snapshot độc lập. |
| Test Data | `name=M16`; `price=1`; C1; headers chung. |
| Các bước | 1. Snapshot. 2. POST. 3. Readback đối chiếu marker/price/category. 4. Cleanup. |
| Expected Result | Sản phẩm mới được tạo với giá dương `1`; product nền không đổi. HTTP/schema TBD. |
| Mức độ oracle | XĐ |

### TC-API03-017 — Giá bằng 0

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API03-017 |
| Requirement / Technique | FR-15; zero boundary; invalid partition |
| Mục tiêu | Xác minh giá `0` không tạo sản phẩm vì không lớn hơn 0. |
| Tiền điều kiện | Admin hợp lệ; C1 tồn tại; snapshot độc lập. |
| Test Data | `name=M17`; `price=0`; C1; headers chung. |
| Các bước | 1. Snapshot. 2. POST. 3. GET list xác minh không có marker và product nền không đổi. |
| Expected Result | Không tạo sản phẩm với giá 0. HTTP/error body TBD. |
| Mức độ oracle | XĐ |

### TC-API03-018 — Giá âm gần 0

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API03-018 |
| Requirement / Technique | FR-15; negative numeric partition; BVA phía âm |
| Mục tiêu | Xác minh giá âm không tạo sản phẩm. |
| Tiền điều kiện | Admin hợp lệ; C1 tồn tại; snapshot độc lập. |
| Test Data | `name=M18`; `price=-0.01`; C1; headers chung. |
| Các bước | 1. Snapshot. 2. POST. 3. GET list xác minh marker vắng mặt và dữ liệu nền không đổi. |
| Expected Result | Giá không dương, không tạo sản phẩm; status/schema TBD. |
| Mức độ oracle | XĐ |

### TC-API03-019 — Thiếu price

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API03-019 |
| Requirement / Technique | FR-15; required-field partition |
| Mục tiêu | Xác minh request thiếu price không tạo sản phẩm. |
| Tiền điều kiện | Admin hợp lệ; C1 tồn tại; snapshot độc lập. |
| Test Data | JSON không có `price`; name hợp lệ; C1; headers chung. |
| Các bước | 1. Snapshot. 2. POST body thiếu price. 3. GET list xác minh không phát sinh record mới. |
| Expected Result | Không tạo sản phẩm vì price bắt buộc; response error contract TBD. |
| Mức độ oracle | XĐ |

### TC-API03-020 — Price null

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API03-020 |
| Requirement / Technique | FR-15; type/required partition |
| Mục tiêu | Xác minh null không đáp ứng trường price bắt buộc là số dương. |
| Tiền điều kiện | Admin hợp lệ; C1 tồn tại; snapshot độc lập. |
| Test Data | `price:null`; name hợp lệ; C1; headers chung. |
| Các bước | 1. Snapshot. 2. POST JSON có price null. 3. GET list kiểm tra không có record mới và product nền không đổi. |
| Expected Result | Null không phải số dương; không tạo sản phẩm. Error schema/status TBD. |
| Mức độ oracle | XĐ |

### TC-API03-021 — Price là chuỗi số

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API03-021 |
| Requirement / Technique | FR-15; JSON type partition |
| Mục tiêu | Xác minh chuỗi số không được mặc định xem là JSON number. |
| Tiền điều kiện | Admin hợp lệ; C1 tồn tại; snapshot độc lập. |
| Test Data | `price="100"` (JSON string); name hợp lệ; C1; headers chung. |
| Các bước | 1. Snapshot. 2. POST giữ nguyên price kiểu string. 3. GET list kiểm tra side effect và ghi response. |
| Expected Result | FR-15 yêu cầu price là số dương; chuỗi JSON không phải number, không tạo sản phẩm. Status/error schema TBD. |
| Mức độ oracle | XĐ |

### TC-API03-022 — Price sai kiểu phi số (DDT)

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API03-022 |
| Requirement / Technique | FR-15; JSON type partitions; DDT |
| Mục tiêu | Kiểm tra các kiểu JSON không phải number cho price. |
| Tiền điều kiện | Admin hợp lệ; C1 tồn tại; reset/snapshot riêng mỗi variant. |
| Test Data | DDT: `price-boolean=false`; `price-array=[]`; `price-object={}`. Các field còn lại hợp lệ; headers chung. |
| Các bước | 1. Với mỗi variant reset/snapshot. 2. POST body giữ nguyên kiểu JSON. 3. GET list xác minh không có marker mới và nền không đổi. |
| Expected Result | Boolean, array và object không phải số dương theo FR-15; không tạo sản phẩm. HTTP/error schema TBD. |
| Mức độ oracle | XĐ |

## Nhóm D — `category_id`

### TC-API03-023 — Category thứ hai có sẵn

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API03-023 |
| Requirement / Technique | FR-15; valid category partition; relation integrity |
| Mục tiêu | Xác minh sản phẩm gắn với category có sẵn đã chọn, không mặc định chỉ dùng category đầu tiên. |
| Tiền điều kiện | C1 và C2 khác nhau, cả hai đã xác minh trong list; Admin hợp lệ; snapshot độc lập. |
| Test Data | `name=M23`; `price=1`; `category_id=C2`; headers chung. |
| Các bước | 1. Xác minh C2 có trong category list. 2. Snapshot products. 3. POST với C2. 4. Readback đối chiếu `category_id=C2`, cleanup. |
| Expected Result | Sản phẩm mới gắn C2 đang tồn tại; sản phẩm nền không đổi. Response schema TBD. |
| Mức độ oracle | XĐ |

### TC-API03-024 — Thiếu category_id

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API03-024 |
| Requirement / Technique | FR-15; required field partition |
| Mục tiêu | Xác minh thiếu category không tạo sản phẩm. |
| Tiền điều kiện | Admin hợp lệ; snapshot products. |
| Test Data | JSON không có `category_id`; name/price hợp lệ; headers chung. |
| Các bước | 1. Snapshot. 2. POST body thiếu category. 3. GET list xác minh không có record mới. |
| Expected Result | Không tạo sản phẩm vì category bắt buộc phải chọn từ danh sách. Error status/body TBD. |
| Mức độ oracle | XĐ |

### TC-API03-025 — Category null

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API03-025 |
| Requirement / Technique | FR-15; required/value partition |
| Mục tiêu | Xác minh null không chỉ định category có sẵn. |
| Tiền điều kiện | Admin hợp lệ; snapshot products. |
| Test Data | `category_id:null`; name/price hợp lệ; headers chung. |
| Các bước | 1. Snapshot. 2. POST. 3. GET list kiểm tra không có sản phẩm mới và nền không đổi. |
| Expected Result | Không tạo vì không chọn category từ danh sách; status/schema lỗi TBD. |
| Mức độ oracle | XĐ |

### TC-API03-026 — Category ID đã xác minh không tồn tại

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API03-026 |
| Requirement / Technique | FR-15; foreign/nonexistent reference; state/data integrity |
| Mục tiêu | Xác minh category không có trong danh sách không được gắn cho sản phẩm. |
| Tiền điều kiện | Chọn C_ABSENT và xác minh nó không nằm trong category list; snapshot products; Admin hợp lệ. |
| Test Data | `category_id=C_ABSENT`; name/price hợp lệ; headers chung. |
| Các bước | 1. Xác minh C_ABSENT vắng trong category list. 2. POST. 3. GET list xác minh không có marker mới và các sản phẩm nền giữ nguyên. |
| Expected Result | Category phải thuộc danh sách có sẵn; không tạo sản phẩm với C_ABSENT. Response error TBD. |
| Mức độ oracle | XĐ |

### TC-API03-027 — Category ID là chuỗi rỗng

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API03-027 |
| Requirement / Technique | FR-15; empty required-value partition |
| Mục tiêu | Xác minh chuỗi rỗng không chọn một category từ danh sách. |
| Tiền điều kiện | Admin hợp lệ; snapshot products. |
| Test Data | `category_id=""`; name/price hợp lệ; headers chung. |
| Các bước | 1. Snapshot. 2. POST. 3. GET list xác minh không có record mới. |
| Expected Result | Không có category được chọn; không tạo sản phẩm. HTTP/error schema TBD. |
| Mức độ oracle | XĐ |

### TC-API03-028 — Category ID dạng chuỗi của một category có thật

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API03-028 |
| Requirement / Technique | FR-15; type/coercion probe |
| Mục tiêu | Làm rõ API chấp nhận chuỗi biểu diễn ID thay cho ID JSON number hay không. |
| Tiền điều kiện | C1 đã xác minh có thật; Admin hợp lệ; snapshot độc lập. |
| Test Data | Nếu C1 có ID `1`, gửi `category_id="1"` dưới dạng JSON string; name/price hợp lệ; headers chung. |
| Các bước | 1. Xác minh ID C1. 2. POST giữ nguyên type string. 3. Readback và ghi nhận được tạo/từ chối, giá trị category sau xử lý nếu có; cleanup nếu tạo. |
| Expected Result | FR-15 yêu cầu chọn category có sẵn nhưng không quy định representation/type của `category_id`; coercion/acceptance TBD. |
| Mức độ oracle | TBD |

### TC-API03-029 — Category ID không phải scalar ID (DDT)

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API03-029 |
| Requirement / Technique | FR-15; invalid reference partitions; DDT |
| Mục tiêu | Kiểm tra giá trị category không chỉ định một mục trong danh sách. |
| Tiền điều kiện | Admin hợp lệ; snapshot/reset riêng cho mỗi variant. |
| Test Data | DDT: `category-boolean=false`; `category-array=[C1]`; `category-object={"id":C1}`; các field khác hợp lệ; headers chung. |
| Các bước | 1. Với từng variant reset/snapshot. 2. POST giữ nguyên JSON type. 3. GET list xác minh marker không xuất hiện, dữ liệu nền không đổi. |
| Expected Result | Các giá trị này không phải lựa chọn trực tiếp một category từ danh sách; không tạo sản phẩm. HTTP/error representation TBD. |
| Mức độ oracle | XĐ |

## Nhóm E — Authentication và Authorization

### TC-API03-030 — Thiếu Authorization

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API03-030 |
| Requirement / Technique | FR-12; SEC-02; unauthenticated side effect |
| Mục tiêu | Xác minh không có JWT thì không thể tạo sản phẩm. |
| Tiền điều kiện | C1 có sẵn; snapshot products; không gửi Authorization. |
| Test Data | Body hợp lệ; không Authorization; `X-Student-Id: 23120274`. |
| Các bước | 1. Snapshot. 2. POST không có Authorization. 3. GET list xác minh marker không xuất hiện và dữ liệu nền không đổi. |
| Expected Result | Thao tác ghi không được thực hiện nếu thiếu JWT; không tạo sản phẩm. Status/schema TBD. |
| Mức độ oracle | XĐ |

### TC-API03-031 — JWT không hợp lệ hoặc Authorization scheme chưa rõ (DDT)

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API03-031 |
| Requirement / Technique | SEC-02; API authentication convention; DDT |
| Mục tiêu | Phân biệt JWT không hợp lệ với khoảng trống về scheme của route. |
| Tiền điều kiện | C1 tồn tại; snapshot riêng; có fixture malformed/expired và JWT Admin hợp lệ được cấp an toàn. |
| Test Data | Variants: `malformed-bearer` (`Bearer not-a-jwt`); `expired-bearer` (JWT fixture đã hết hạn); `scheme-basic` (Basic + JWT Admin hợp lệ); `scheme-token` (Token + JWT Admin hợp lệ). Body hợp lệ; header MSSV luôn có. |
| Các bước | 1. Reset/snapshot từng variant. 2. Gửi POST với Authorization tương ứng. 3. GET list và ghi nhận side effect; cleanup nếu sản phẩm được tạo. |
| Expected Result | Malformed/expired JWT không phải JWT hợp lệ theo SEC-02 và không được tạo record; status/schema TBD. API Spec không ghi tường minh scheme riêng tại §3.3, nên outcome Basic/Token để TBD cho tới khi scheme requirement được xác nhận. |
| Mức độ oracle | XĐ cho malformed/expired; TBD cho scheme variants |

### TC-API03-032 — JWT hợp lệ nhưng thiếu role admin trong token (DDT)

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API03-032 |
| Requirement / Technique | FR-12; SEC-03; role claim partitions |
| Mục tiêu | Xác minh token không có role admin không được phép tạo sản phẩm. |
| Tiền điều kiện | Có JWT ký hợp lệ cho disposable test, role claim thiếu hoặc giá trị khác admin; snapshot riêng. |
| Test Data | DDT: `role-claim-missing`; `role-claim-Admin` (chữ hoa A, không bằng literal `admin`); body còn lại hợp lệ; headers MSSV. |
| Các bước | 1. Reset/snapshot. 2. POST với từng JWT fixture. 3. GET list xác minh không có marker và nền không đổi. |
| Expected Result | FR-12/SEC-03 yêu cầu role `admin` trong token; hai variant không thỏa điều kiện và không tạo sản phẩm. Error status/schema TBD. |
| Mức độ oracle | XĐ |

### TC-API03-033 — User JWT hợp lệ không có quyền Admin

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API03-033 |
| Requirement / Technique | FR-12; SEC-02/03; authorization role |
| Mục tiêu | Xác minh JWT hợp lệ của User không đủ quyền tạo sản phẩm. |
| Tiền điều kiện | `H(U1)` hợp lệ, role token là `user`; C1 tồn tại; snapshot products. |
| Test Data | Body hợp lệ; Authorization Bearer `H(U1)`; header MSSV. |
| Các bước | 1. Snapshot. 2. User gửi POST. 3. GET list xác minh marker vắng và dữ liệu nền không đổi. |
| Expected Result | Endpoint ghi sản phẩm yêu cầu role admin trong token; User không tạo được sản phẩm. Status/error schema TBD. |
| Mức độ oracle | XĐ |

### TC-API03-034 — Body role không nâng quyền User

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API03-034 |
| Requirement / Technique | FR-12; SEC-03; authorization/role escalation probe |
| Mục tiêu | Xác minh field role trong body không thay thế role trong JWT. |
| Tiền điều kiện | `H(U1)` hợp lệ với role `user`; C1 tồn tại; snapshot. |
| Test Data | Body hợp lệ kèm field dư `role: "admin"`; Authorization Bearer `H(U1)`; header MSSV. |
| Các bước | 1. Snapshot. 2. User gửi POST với field role dư. 3. GET list xác minh không có sản phẩm mới. |
| Expected Result | FR-12 yêu cầu role admin trong token; body không làm User thành Admin, nên không tạo sản phẩm. Việc từ chối/bỏ qua field dư nói chung không được khẳng định. HTTP/schema TBD. |
| Mức độ oracle | XĐ cho authorization |

### TC-API03-035 — Admin JWT hợp lệ được phép tạo sản phẩm

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API03-035 |
| Requirement / Technique | FR-12; SEC-02/03; positive authorization control |
| Mục tiêu | Dùng Admin token hợp lệ làm control cho các test từ chối authorization. |
| Tiền điều kiện | `H(Admin)` ký hợp lệ và role trong token đúng `admin`; category C1 tồn tại; snapshot độc lập. |
| Test Data | Body hợp lệ mới `name=M35`, `price=1`, `category_id=C1`; Authorization Bearer `H(Admin)`; header MSSV. |
| Các bước | 1. Snapshot list. 2. Admin gửi POST. 3. GET list xác minh marker xuất hiện, các field FR-15 khớp, sản phẩm nền không đổi. 4. Cleanup đúng ID mới. |
| Expected Result | Admin thỏa điều kiện FR-12/SEC-02/03 và dữ liệu FR-15 hợp lệ; một sản phẩm mới được quan sát. HTTP status/body/schema TBD. |
| Mức độ oracle | XĐ |

