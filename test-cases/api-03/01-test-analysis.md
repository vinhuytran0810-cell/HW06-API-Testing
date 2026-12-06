# API 03 — Phân tích và Quality Check

- **API:** `POST /api/products` — Pool C — FR-15.
- **MSSV:** `23120274`.
- **Trạng thái:** Hoàn thành phân tích bước 1–5, sinh bộ AI-generated bước 6 và Quality Check bước 7 theo Agent Skill `api-test-generator`. Chưa Human Audit, chưa Execute.
- **Phạm vi:** Tạo sản phẩm bằng endpoint mục tiêu; request hỗ trợ chỉ để chuẩn bị fixture, readback và cleanup trên disposable SUT. Chưa gửi request.

## 1. Nguồn và quy ước

| Nhãn | Ý nghĩa |
|---|---|
| **[API Spec]** | `specs/api_specification.md` §3.3: `POST /api/products`, dành cho Admin; body example có `name`, `price`, `description`, `imageUrl`, `category_id`. Đây là ví dụ, không phải schema hoàn chỉnh. |
| **[FR]** | `eshop-sut/README.md`: FR-12 yêu cầu thao tác ghi `/api/products` có JWT hợp lệ và `role='admin'` trong token; FR-15 yêu cầu name, price, category; FR-14 hỗ trợ chuẩn bị category. |
| **[SEC]** | `eshop-sut/README.md`, SEC-01–07. |
| **[Source]** | Đọc tĩnh `eshop-sut/backend/server.js`, `backend/database.js`, và component hiển thị sản phẩm trong `frontend-web`/`frontend-admin`. Mô tả implementation, không dùng thay oracle. |
| **[AI nhận định/TBD]** | Nội dung chưa được quy định; không dùng làm tiêu chí PASS/FAIL cho tới khi được làm rõ. |
| **[Quy ước bài tập]** | Mọi HTTP request mục tiêu và hỗ trợ có `X-Student-Id: 23120274`, theo yêu cầu sinh viên. |

Token/credential chỉ biểu diễn bằng fixture như `H(Admin)`, `H(U1)`; không đưa thông tin thật vào test data.

## 2. Bước 1 — API Contract Analysis

| Tham số/quy tắc | Vị trí | Nội dung có căn cứ | Nguồn | Khoảng trống |
|---|---|---|---|---|
| Method/endpoint | Request | `POST /api/products`; Admin tạo sản phẩm. | [API Spec] §3.3; [FR] FR-15 | Không có path/query parameter. |
| `name` | JSON body | Bắt buộc, tối đa 255 ký tự. | [FR] FR-15 | Cách đếm Unicode, trim khoảng trắng, null/empty semantics chưa giải thích. |
| `price` | JSON body | Bắt buộc là số `> 0`. | [FR] FR-15 | Không nêu max, precision, integer/decimal, currency scale. |
| `category_id` | JSON body | Bắt buộc, phải chọn từ danh sách category có sẵn. | [FR] FR-15; body example §3.3 | Không nêu type/format ID, hành vi khi category không tồn tại/đã xóa. |
| `description` | JSON body | Có trong mẫu. | [API Spec] §3.3 | Không nêu required/type/length/nullability/content rule. |
| `imageUrl` | JSON body | Có trong mẫu. | [API Spec] §3.3 | Không nêu required/type/URL format/scheme/length/nullability. |
| Field khác | JSON body | Không liệt kê trong mẫu. | [API Spec] §3.3 | Không có quy tắc `additionalProperties`; không mặc định phải từ chối. |
| Headers | Header | JWT hợp lệ và role admin trong token theo FR-12/SEC-02/03; dùng Bearer convention và `X-Student-Id: 23120274`. | [FR]/[SEC]; quy ước bài tập | §3.3 không nêu scheme/content type ngay cạnh endpoint; không đặt status cho header sai/mất. |
| Success response | Response | Chức năng tạo sản phẩm. | [API Spec] §3.3; [FR] FR-15 | HTTP status, Content-Type, JSON shape, `id`, `message`, kiểu/nullability đều TBD. |
| Error response | Response | FR-15 quy định validation; FR-12/SEC quy định quyền truy cập. | [FR]/[SEC] | Status, error schema, message và transaction behavior không nêu. |
| Hậu điều kiện | Data | Một request hợp lệ nhằm tạo một sản phẩm mới. | [API Spec] §3.3; [FR] FR-15 | Không nêu idempotency/retry, duplicate name hoặc guarantee response trả ID. |

### Request hỗ trợ và fixture/checkpoint

- `GET /api/products`: snapshot list trước/sau, nhận diện sản phẩm bằng tên marker duy nhất; API Spec §3.1 mô tả list. Exact response schema chưa đặc tả.
- `GET /api/categories`: chọn/đối chiếu category. Nếu cần fixture mới, dùng `POST /api/categories` trên disposable SUT; `DELETE /api/products/:id` chỉ cleanup đúng sản phẩm do lượt test tạo. Request hỗ trợ cần Admin JWT phù hợp và `X-Student-Id: 23120274`.
- Snapshot product IDs/data trước request; marker duy nhất theo test/variant. Auth/validation failure: marker vắng mặt, dữ liệu nền không đổi. Success: một record marker mới, các field FR-15 khớp, product nền giữ nguyên. Cleanup theo ID mới tạo rồi verify absence.
- Response GET chưa có schema chính thức. Nếu readback không trả trường cần thiết thì checkpoint TBD/blocked, không giả định cấu trúc.
- Mọi HTTP request hỗ trợ, gồm GET, category fixture và cleanup, phải mang `X-Student-Id: 23120274`. Không dùng client UI phát sinh request nếu không đảm bảo header.

### Ghi nhận tĩnh từ source (không là oracle)

- `backend/server.js` hiện khai báo `POST /api/products` không gắn `authenticateToken`; handler lấy body fields và INSERT. Đây là hành vi source cần đối chiếu khi Execute, không thay đổi FR-12.
- INSERT hiện dùng placeholder và params, là source evidence cho SEC-05 của handler; black-box không chứng minh cơ chế bind.
- `backend/database.js` hiện khai báo `price INTEGER`, `category_id INTEGER`, không khai báo FK category. Không dùng implementation để đổi FR-15 “số dương” thành integer hoặc suy diễn rule FK.
- `GET /api/products/:id` hiện có nhánh trả `price` thành string với một số ID; không dùng làm response oracle. GET list là readback ưu tiên nhưng schema vẫn TBD.
- UI web render product name/description bằng React expression; `Home.jsx` dùng `alt=""` cho ảnh. Đây là source observation, không phải runtime test; SEC-04 cần UI evidence. Alt text thuộc FR-05/FR-24, không phải oracle của POST.

## 3. Bước 2 — Domain Partitioning và BVA

| Partition ID | Tham số | Miền/đại diện | Oracle theo tài liệu |
|---|---|---|---|
| N-1 | `name` | Chuỗi dài 1 | Hợp lệ theo required/max 255. |
| N-2 | `name` | 254, 255 ký tự ASCII | Hợp lệ; 255 là max. |
| N-3 | `name` | 256 ký tự ASCII | Không hợp lệ; không tạo sản phẩm. Error schema TBD. |
| N-4 | `name` | Thiếu field, chuỗi rỗng | Không đáp ứng required; không tạo sản phẩm. Error schema TBD. |
| N-5 | `name` | `null`, whitespace-only | Null/trim semantics chưa nêu; không mặc định khoảng trắng là rỗng. |
| N-6 | `name` | Unicode/Vietnamese dưới max | Hợp lệ về nội dung/giới hạn; quy tắc đếm Unicode chưa định nghĩa. |
| N-7 | `name` | Markup/SQL-like text trong max | Không có rule cấm; kiểm tra SEC-04/05, không yêu cầu từ chối ký tự. |
| P-1 | `price` | `1` | Hợp lệ vì số `>0`. |
| P-2 | `price` | `0.01` | Hợp lệ theo “số dương”; precision/scale TBD, không xem đây là bước tiền tệ quy định. |
| P-3 | `price` | `0` | Không hợp lệ. |
| P-4 | `price` | `-0.01` | Không hợp lệ; không đặt min/max. |
| P-5 | `price` | Thiếu/null/string/boolean/array/object | Thiếu/null không đáp ứng required; non-number không thỏa “là số”. Error response TBD. |
| C-1 | `category_id` | Category hiện hữu C1/C2 | Hợp lệ theo chọn từ danh sách có sẵn. |
| C-2 | `category_id` | Thiếu/null/rỗng/ID đã xác minh không tồn tại | Không chọn category có sẵn; không tạo sản phẩm. Response TBD. |
| C-3 | `category_id` | Chuỗi ID, boolean/array/object | Type/coercion chưa đặc tả; chuỗi ID TBD, kiểu khác khảo sát không đặt status. |
| D-1 | `description` | Thiếu/null/số/array | Body example có field nhưng FR-15 không quy định accept/reject/type/persistence. TBD. |
| I-1 | `imageUrl` | Thiếu/null/malformed URL | Không có contract required/format; TBD. |
| A-1 | Authorization | JWT Admin hợp lệ | Điều kiện hợp lệ theo FR-12/SEC-02/03. |
| A-2 | Authorization | Thiếu/malformed/expired | Không đạt JWT hợp lệ; không tạo sản phẩm. Status/body TBD. |
| A-3 | Actor | User JWT, JWT role thiếu/khác admin | Không thỏa role admin trong token; không tạo sản phẩm. |
| A-4 | Body role | User JWT + `role: "admin"` trong body | Body không thay thế role trong token; chính sách field dư ngoài authorization TBD. |
| A-5 | Scheme | Basic/Token cùng JWT Admin hợp lệ | Scheme cho route này chưa nêu cụ thể cạnh endpoint; outcome TBD nếu chưa xác nhận header contract. |

### BVA có căn cứ

| Biên | Dưới biên | Tại biên | Phía hợp lệ | Căn cứ |
|---|---|---|---|---|
| Name tối đa 255 | 256 invalid | 255 valid | 254 valid | FR-15; chuỗi ASCII để tránh giả định cách đếm Unicode. |
| Price `>0` | `-0.01` invalid | `0` invalid | `0.01` valid representative | FR-15; precision/step không quy định, không đặt ngưỡng tiền tệ. |

Không có BVA có căn cứ cho description, imageUrl, category ID range hay Additional Properties.

## 4. Bước 3 — State Transition Analysis

FR-15 mô tả CRUD, không có Product State Machine. Chỉ phân tích hậu điều kiện tồn tại của thao tác create; không tạo thêm trạng thái nghiệp vụ.

| State | Trước | Actor/sự kiện | Sau | Căn cứ/phân loại |
|---|---|---|---|---|
| S0→S1 | Marker chưa có trong snapshot | Admin JWT hợp lệ, name/price/category hợp lệ | Một sản phẩm marker mới xuất hiện với các field FR-15 | Hậu điều kiện trực tiếp từ chức năng tạo; response contract TBD. |
| S0→S0 | Snapshot trước | Thiếu/sai JWT hoặc role không phải admin | Không tạo record mới | FR-12, SEC-02/03; status/schema TBD. |
| S0→S0 | Snapshot trước | Name/price/category vi phạm FR-15 | Không tạo record mới | FR-15; error representation TBD. |
| S0→? | Snapshot trước | Field description/imageUrl thiếu/null/sai kiểu | Chưa xác định | Không có rule chính thức. |
| S0→? | Snapshot trước | Lặp cùng request/duplicate name | Chưa xác định | Không có idempotency/unique-name requirement. Dùng marker riêng, không retry mù. |

Bất biến kiểm tra: không thay đổi sản phẩm nền; auth/validation failure không tạo marker; success tạo một record marker, đối chiếu name/price/category. Exact GET schema là khoảng trống. Cleanup chỉ xóa ID do test tạo và verify absence; không phải oracle của POST.

## 5. Bước 4 — Security Analysis

| SEC | Áp dụng | Tình huống/oracle | Cách kiểm chứng và giới hạn |
|---|---|---|---|
| SEC-01 password plaintext | Không trực tiếp | Endpoint không nhận/lưu mật khẩu. | Không dùng response sản phẩm để kết luận password storage. |
| SEC-02 JWT hợp lệ | Trực tiếp | Thiếu/malformed/expired token không được tạo sản phẩm. | Kiểm tra bị chặn và snapshot không có marker; status/schema TBD. |
| SEC-03 role admin trong token | Trực tiếp qua FR-12 | User, missing role hoặc role khác không tạo sản phẩm; body `role=admin` không thay role claim. | Xác minh side effect, không chỉ message/status. |
| SEC-04 escape khi render UI | Downstream, không đủ qua API | Tạo tên chứa markup hợp lệ theo FR-15 rồi kiểm tra hiển thị an toàn. | Cần UI evidence và bảo đảm mọi HTTP request do client phát sinh cũng có header MSSV; nếu không, checkpoint chưa khả thi. Không kết luận từ JSON/source đơn thuần. |
| SEC-05 parameterized query | Có liên quan trường insert | SQL-like name không làm thay đổi sản phẩm nền và được xử lý như dữ liệu. | Black-box kiểm tra side effect/literal; không chứng minh cách bind. Source hiện có placeholder/params là source evidence riêng. |
| SEC-06 role khi sửa hồ sơ | Không áp dụng | Không phải API profile. | Ngoài phạm vi. |
| SEC-07 OTP | Không áp dụng | Không xử lý OTP. | Ngoài phạm vi. |

Không ghi credential thật. Token invalid/expired/role khác phải là fixture disposable. Không áp đặt HTTP `400/401/403`. SEC-04 cần checkpoint UI; SEC-05 black-box không đủ chứng minh query mechanism.

## 6. Bước 5 — Response Schema Analysis

| ID | Response/schema | Assertion có căn cứ | Trạng thái |
|---|---|---|---|
| Q-REQ-1 | Request body | FR-15: name required/max 255; price required number `>0`; category required/exists. | Constraints xác định; Unicode counting, precise null/type details còn thiếu. |
| Q-REQ-2 | Request body fields | `description`, `imageUrl` có trong ví dụ. | Required/type/nullable/format/bounds TBD. |
| Q-REQ-3 | Headers | JWT hợp lệ + role admin trong token; `X-Student-Id` theo yêu cầu bài tập. | Scheme/header format cụ thể ở route chưa được nhắc lại; Content-Type chưa nêu tường minh. |
| Q-S-1 | Success | Nghiệp vụ tạo sản phẩm có thể quan sát qua hậu điều kiện. | HTTP status, Content-Type, JSON shape/keys/types/nullability, `id`/`message` TBD. |
| Q-E-1 | Validation error | Vi phạm FR-15 không sinh record. | Status, schema, message, field path/code TBD. |
| Q-E-2 | Auth/authorization error | SEC-02/03 và FR-12 yêu cầu actor hợp lệ. | Error status/body schema TBD. |
| Q-RB-1 | GET list checkpoint | Dùng list/delta và marker để xác minh hậu điều kiện. | GET list chức năng có nêu nhưng response schema chưa có; checkpoint field có thể cần xác nhận. |

Không tạo JSON Schema từ response source. Mẫu request không chứng minh schema đầy đủ; response hiện tại cũng không tự thành contract.

## 7. Bước 6 — Test Case Generation/Coverage

`02-ai-generated-test-cases.md` có 35 ID liên tục. DDT gộp biến thể cùng mục tiêu, không tính variant thành ID mới.

| Coverage | IDs |
|---|---|
| Create hợp lệ, name bounds/required/character | 001–012 |
| Description/imageUrl chưa đủ đặc tả | 013–014 |
| Price positive/boundary/required/type | 015–022 |
| Category selection/invalid representation | 023–029 |
| Authentication/authorization/role escalation | 030–035 |
| SEC-02/03 | 030–035 |
| SEC-04 | 011; UI checkpoint phụ thuộc môi trường/client tuân thủ header |
| SEC-05 | 012; black-box side-effect, không tuyên bố chứng minh parameterization |
| State/data integrity | Snapshot/list delta và cleanup trong mọi case ghi dữ liệu |
| Schema | Q-S/Q-E response chưa có exact schema; không đặt status/body |

## 8. Bước 7 — Quality Check

| Hạng mục | Kết quả |
|---|---|
| Case/ID | 35 AI-generated, `TC-API03-001`–`TC-API03-035`, không trùng. |
| Trùng mục tiêu | Không phát hiện; DDT chỉ gộp biến thể cùng mục tiêu. |
| Oracle chính xác định | 28 case theo FR-12/15 hoặc SEC-02/03. |
| Oracle chính TBD | 5 case: TC-008 (null name), TC-009 (whitespace name), TC-013/014 (description/imageUrl ngoài constraint), TC-028 (string category ID). TC-032 có variants scheme chưa rõ, còn malformed/expired variants có oracle xác định. |
| Case có checkpoint phụ thiếu bằng chứng | 2: TC-011 cần render UI SEC-04; TC-012 black-box không chứng minh cơ chế SEC-05. |
| BVA | Name 254/255/256; price âm/0/dương. Không tuyên bố BVA nơi thiếu bounds. |
| Data/fixture | Kế hoạch snapshot, marker, category, readback và cleanup có nêu; runtime chưa xác nhận. |
| Response schema | Success/error schema TBD; không tự đặt HTTP status. |
| Header | Mọi request mục tiêu/hỗ trợ phải có `X-Student-Id: 23120274`. |
| Human/Execute | Chưa Human Audit, chưa Execute; AI không gán verdict VALID/INVALID/INCOMPLETE thay sinh viên. |

### Câu hỏi cho Human Audit

1. `description`/`imageUrl` có required, nullable, kiểu hoặc format nào không?
2. 255 ký tự đếm theo đơn vị Unicode nào?
3. Giá có cho số thập phân hoặc có precision/max nào không?
4. `category_id` có kiểu/format cụ thể không? String ID có được phép không?
5. Scheme Authorization nào được quy định riêng cho POST này?
6. Readback endpoint/schema nào được chấp nhận và có thể kiểm tra UI SEC-04 đồng thời bảo đảm mọi backend request có header MSSV không?

Chưa có kết quả kiểm thử; mọi kết luận runtime cần bằng chứng riêng sau khi Execute được duyệt.

