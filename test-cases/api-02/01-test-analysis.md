# API 02 — Phân tích và Quality Check

- **API:** `PUT /api/orders/:id/cancel` — Pool B — FR-10.
- **MSSV:** `23120274`.
- **Trạng thái:** Phân tích các bước 1–5, sinh test case bước 6 và Quality Check bước 7 theo `api-test-generator`; AI-generated, chưa Human Audit, chưa Execute.
- **Phạm vi:** Chỉ API hủy đơn và các request hỗ trợ cần để thiết lập/xác minh trạng thái. Không thực thi request.

## 1. Nguồn và quy ước đọc

| Nhãn | Ý nghĩa |
|---|---|
| **[Đặc tả]** | `specs/api_specification.md`, mục 4.6: endpoint đổi trạng thái đơn thành `canceled`, chỉ khi đơn chưa giao. |
| **[FR]** | `eshop-sut/README.md`, FR-10/11/12/20: state machine, lịch sử đơn, kiểm soát truy cập và mô tả UI. |
| **[SEC]** | `eshop-sut/README.md`, SEC-01–07. |
| **[Source]** | Quan sát tĩnh `eshop-sut/backend/server.js`; chỉ dùng để nhận diện hành vi hiện có và điểm cần điều tra, không làm oracle. |
| **[AI nhận định/TBD]** | Phân tích hoặc chính sách chưa được tài liệu quy định; cần sinh viên/đặc tả làm rõ trước khi chốt oracle. |

Mọi request mục tiêu và hỗ trợ (đăng nhập, checkout/seed nếu được duyệt, chuyển trạng thái bằng API admin, GET xác minh) phải gửi `X-Student-Id: 23120274`. `Authorization` thay đổi theo tình huống và không được ghi credential thật vào tài liệu. Các fixture phải nằm trên SUT disposable được phép kiểm thử. Hiện chưa có fixture script API02; tính khả thi của việc tạo/khôi phục từng trạng thái cần được xác nhận trước Execute.

## 2. Bước 1 — Phân tích hợp đồng API

| Tham số/quy tắc | Vị trí | Nội dung có căn cứ | Nguồn | Khoảng trống |
|---|---|---|---|---|
| HTTP method/path | Request | `PUT /api/orders/:id/cancel` | [Đặc tả] §4.6 | Không nêu chuẩn hóa/encoding của `:id`. |
| `id` | Path | Định danh đơn hàng | [Đặc tả] endpoint | Không nêu kiểu, required semantics, định dạng, miền số, giới hạn hoặc hành vi ID không tồn tại. |
| Query | Query | Không được nêu | [Đặc tả] §4.6 | Không rõ có bỏ qua hay từ chối query dư. |
| Headers | Header | API đơn hàng cần `Authorization: Bearer <token>` theo yêu cầu chung; mọi request bài tập có thêm `X-Student-Id: 23120274`. | [Đặc tả] phần API đơn hàng; quy định HW06 | Content-Type và header khác chưa đặc tả cho request không có body. |
| Body | Body | Không nêu request body. | [Đặc tả] §4.6 | Không có schema; không thể mặc định body rỗng là bắt buộc hoặc field dư phải bị từ chối. |
| Xác thực | Header | JWT Bearer hợp lệ cho API bảo mật. | [SEC] SEC-02; đặc tả API | HTTP status/error schema cho token thiếu/sai/hết hạn chưa nêu. |
| Trạng thái | Nghiệp vụ | Hủy đổi trạng thái sang `canceled`, chỉ khi chưa giao; FR-10 nêu rõ chỉ hủy từ `pending` hoặc `confirmed`. | [Đặc tả] §4.6; [FR] FR-10 | Định nghĩa “chưa giao” ở API và trạng thái `shipping` có mâu thuẫn/không rõ actor như phần state analysis. |
| Actor/quyền sở hữu | Authorization | FR-10 nói User/Admin có thể hủy `pending` và `confirmed`; ở `shipping`, User không tự hủy, chỉ Admin có thể thao tác. | [FR] FR-10 | Chưa chỉ rõ endpoint `/api/orders/:id/cancel` có nhận Admin hay Admin dùng endpoint status riêng; chưa quy định User có thể hủy đơn người khác hay không. FR-11 chỉ quy định quyền xem. |
| Success response | Response | Không định nghĩa status, Content-Type hay schema. | [Đặc tả] §4.6 | Toàn bộ response contract TBD. |
| Error response | Response | FR-10 yêu cầu lỗi với thông báo phù hợp cho chuyển trạng thái không hợp lệ. | [FR] FR-10 | Không nêu status, schema, message chính xác, lỗi quyền sở hữu/ID không tồn tại. |

### Request hỗ trợ và điều kiện fixture

Source có `POST /api/checkout`, `GET /api/orders/my-orders`, `GET /api/orders/:id`, và `PUT /api/admin/orders/:id/status`; các route này chỉ là ứng viên hỗ trợ, không đồng nghĩa đã có contract/fixture được chấp nhận cho Execute. FR-10 cho phép admin chuyển `pending→confirmed`, `confirmed→shipping`, `shipping→delivered`; nhưng trạng thái `canceled` là trạng thái cuối theo state machine và không có đường reset được tài liệu quy định. Mỗi lượt cần ID đơn, chủ sở hữu, actor/token và trạng thái ban đầu được xác minh độc lập; tránh dùng cùng một đơn đã bị thay đổi cho các case tiếp theo.

## 3. Bước 2 — Domain Partitioning và BVA

| ID | Tham số/miền | Đại diện | Kỳ vọng có căn cứ / loại oracle |
|---|---|---|---|
| D-ID-1 | ID hiện hữu, thuộc người gọi | ID đơn fixture owner đang `pending` hoặc `confirmed` | Có thể kiểm tra hậu điều kiện `canceled` [FR-10]. |
| D-ID-2 | ID hiện hữu, không thuộc người gọi | ID fixture của tài khoản khác | Quy tắc hủy chéo chủ sở hữu chưa đặc tả; quan sát, oracle policy TBD. |
| D-ID-3 | ID không tồn tại | ID đã xác minh không tồn tại | Phản hồi/che giấu tồn tại TBD; không được làm thay đổi đơn khác. |
| D-ID-4 | ID rỗng, âm, 0, chữ, cực lớn, ký tự mã hóa | Các đại diện riêng | Không có kiểu/miền/biên được đặc tả; chỉ là khảo sát hợp đồng, không gán hợp lệ/không hợp lệ. |
| D-AUTH-1 | Bearer hợp lệ | User owner | SEC-02. |
| D-AUTH-2 | Thiếu/sai/hết hạn/chữ ký sai | Token fixture an toàn | Phải không được thực hiện thao tác được bảo vệ theo SEC-02; status/schema TBD. |
| D-ACTOR-1 | User | Owner và non-owner | FR-10 nêu User; chính sách sở hữu chưa nói rõ cho hủy. |
| D-ACTOR-2 | Admin | Tài khoản admin fixture | FR-10 nêu Admin ở một số transition; route mục tiêu chưa rõ. |
| D-STATE | `pending`, `confirmed`, `shipping`, `delivered`, `canceled` | Một đơn fixture cho mỗi trạng thái | Hai trạng thái hủy được phép rõ nhất là pending/confirmed; shipping/delivered/canceled theo FR-10 là không được User hủy, phần admin/shipping cần làm rõ. |
| D-BODY | Không body; JSON object/null/scalar/array; malformed JSON; content type khác | Đại diện riêng | Request body không được quy định; không kết luận từ chối/chấp nhận. |
| D-QUERY | Không query / query dư | Ví dụ tham số không liên quan | Chính sách query dư TBD. |

**BVA:** Không có ràng buộc số/chuỗi/độ dài của `id`, nên không xác định được biên hợp lệ, bước nhảy hay giá trị ngay dưới/trên biên. Các giá trị `0`, âm, chữ và rất lớn là khảo sát phân vùng giả định, không được gọi là BVA có oracle. Không có tham số body/query được đặc tả để áp dụng BVA.

## 4. Bước 3 — State Transition Analysis

### State machine được tài liệu nêu

| Trạng thái trước | Actor/sự kiện | Kết quả theo FR-10 | Phân loại |
|---|---|---|---|
| `pending` | User/Admin hủy | `canceled` | Hợp lệ; hậu điều kiện có oracle. |
| `confirmed` | User/Admin hủy | `canceled` | Hợp lệ; hậu điều kiện có oracle. |
| `pending` | Admin xác nhận | `confirmed` | Hợp lệ, chỉ dùng chuẩn bị fixture qua kênh được duyệt. |
| `confirmed` | Admin giao hàng | `shipping` | Hợp lệ, chỉ dùng chuẩn bị fixture. |
| `shipping` | Admin hoàn tất giao | `delivered` | Hợp lệ, chỉ dùng chuẩn bị fixture. |
| `shipping` | User hủy | Không được tự hủy | FR-10 nêu hạn chế; cần xác minh không đổi trạng thái. |
| `delivered` | Hủy | Không cho hủy vì đã giao | Có căn cứ từ “chỉ khi chưa giao”; không đổi trạng thái. |
| `canceled` | Hủy lặp lại | Không có chuyển tiếp ra khỏi final state | FR-10 xác định `canceled` final; lỗi lặp cần phù hợp, status/message TBD. |
| `shipping` | Admin hủy qua endpoint mục tiêu | Chưa xác định | Mô tả “chỉ Admin có thể thao tác” không chỉ rõ hành động/route; không khẳng định được `shipping→canceled`. |
| `delivered`/`canceled` | Admin status update | Không có outbound transition trong sơ đồ | Chuyển trạng thái không hợp lệ theo state machine; việc chuẩn bị fixture phải tránh đường không hợp lệ. |

### Bất biến và quan sát

- Với transition hợp lệ pending/confirmed: chính đơn đích chuyển sang `canceled`; không làm đổi ID/chủ sở hữu/đơn fixture đối chứng. Căn cứ: ý nghĩa endpoint và FR-10.
- Với transition bị từ chối, kỳ vọng nghiệp vụ là trạng thái không thay đổi khi từ chối thao tác; FR-10 yêu cầu invalid transition trả lỗi. Chi tiết phản hồi vẫn TBD.
- `delivered` và `canceled` là trạng thái cuối theo sơ đồ. Canceled không có transition lặp được mô tả.
- Source tại `server.js` kiểm tra owner trong truy vấn, chỉ chặn `delivered` và `canceled`, rồi cập nhật các status khác thành canceled. Đây là **hành vi source quan sát**, khác với FR-10 ở `shipping`; không dùng để quyết định Expected Result.
- Source route admin status hiện có logic chuyển trạng thái riêng. Điều này không giải quyết câu hỏi hợp đồng rằng Admin có nên gọi endpoint mục tiêu hay không.

## 5. Bước 4 — Security Analysis

| Yêu cầu | Áp dụng | Tình huống / oracle | Cách kiểm chứng và giới hạn |
|---|---|---|---|
| SEC-01 mật khẩu không lưu plaintext | Không trực tiếp | Endpoint không nhận/đổi mật khẩu. | Cần kiểm tra storage/source/database ở phạm vi khác; không phải oracle của API cancel. |
| SEC-02 JWT hợp lệ | Trực tiếp | Thiếu, malformed, sai chữ ký, hết hạn hoặc sai scheme: thao tác được bảo vệ không được thực hiện; trạng thái đơn giữ nguyên. | Black-box xác minh chặn và snapshot trạng thái; status/error schema TBD. |
| SEC-03 API Admin phải kiểm tra role admin | Có liên quan nhưng route mục tiêu chưa rõ | Kiểm tra user token không được quyền thực hiện tác vụ chỉ dành cho Admin; cần xác định endpoint mục tiêu có hỗ trợ Admin và quyền owner trước. | FR-10 nói actor khác nhau theo state; không mặc định `/cancel` là admin route. So sánh role/token và trạng thái. |
| SEC-04 escape dữ liệu hiển thị UI | Không trực tiếp | API không render UI. | Cần kiểm chứng tại UI; không suy ra từ JSON response. |
| SEC-05 Parameterized Query | Liên quan tới `id` | ID injection-like không được làm hủy đơn ngoài fixture mục tiêu hoặc tác động dữ liệu khác. | Black-box kiểm tra side effect hữu hạn; không thể chứng minh cách bind tham số. Chứng minh parameterization cần review source/DB tracing, nhưng không thay thế oracle nghiệp vụ. |
| SEC-06 cấm đổi role khi cập nhật hồ sơ | Không áp dụng | Không cập nhật hồ sơ/role. | Ngoài endpoint. |
| SEC-07 OTP reset password | Không áp dụng | Không dùng OTP. | Ngoài endpoint. |

**Authorization/IDOR:** FR-11 chỉ giới hạn xem lịch sử, không nêu quyền hủy chéo chủ. Do đó case non-owner được giữ để làm rõ policy và kiểm tra không tác động ngoài ý muốn, nhưng không khẳng định endpoint bắt buộc trả lỗi/404. Nếu có từ chối, so sánh trạng thái đơn trước/sau; không dựa riêng vào message. **Mass assignment:** body không được mô tả; các trường `status`, `user_id`, `id` trong body là probe, không có yêu cầu từ chối cụ thể. Oracle tối thiểu: thao tác mục tiêu không được đổi owner hoặc áp dụng giá trị status ngoài mục đích hủy; hành vi body nói chung TBD.

## 6. Bước 5 — Response Schema Analysis

| Schema ID | Response | Nội dung có căn cứ | TBD / checkpoint |
|---|---|---|---|
| R-S-1 | Success | Ý nghĩa nghiệp vụ: đơn đủ điều kiện chuyển thành `canceled`. | HTTP status, Content-Type, body, message, key/type/nullability chưa đặc tả. Checkpoint chính là trạng thái đơn sau request; response chỉ lưu quan sát cho tới khi contract được bổ sung. |
| R-E-1 | Invalid transition | FR-10 yêu cầu trả lỗi với message phù hợp. | Status, schema, exact message và field chưa định nghĩa. Checkpoint: lỗi được trả; trạng thái không đổi. |
| R-E-2 | Authentication/authorization | SEC-02 yêu cầu JWT hợp lệ; quyền actor/owner còn khoảng trống như trên. | Status/body/schema chưa nêu; checkpoint xác thực bằng request bị chặn và snapshot không đổi. |
| R-E-3 | ID không tồn tại / malformed request | Không có response contract cụ thể. | Mọi status/body/content type TBD; không gán bằng implementation. |
| R-H-1 | Hậu điều kiện dữ liệu | Trạng thái order `canceled` nếu transition hợp lệ; trạng thái giữ nguyên nếu transition không hợp lệ hoặc thiếu xác thực. | Nguồn trạng thái độc lập và khả năng readback cần xác nhận trước Execute. `GET /api/orders/:id` trong source là ứng viên quan sát, không phải schema được đặc tả. |

Không lập JSON Schema giả định. Mẫu response source (nếu có) chỉ là baseline quan sát khi Execute được phép và phải được ghi nhãn riêng, không thành yêu cầu chính thức.

## 7. Bước 6 — Coverage plan và điều kiện dữ liệu

- 35 case trong `02-ai-generated-test-cases.md`; mỗi case có một mục tiêu chính, ID duy nhất.
- Coverage: owner pending/confirmed; shipping/delivered/canceled; repeated cancel; đối chứng đơn khác; owner và non-owner; User/Admin và khoảng trống route/role; JWT thiếu/sai/hết hạn/scheme; ID tồn tại/không tồn tại/đại diện biên khảo sát; body/query dư; injection-like path; response và hậu điều kiện.
- DDT dùng cho tập giá trị cùng một mục tiêu (ID biên khảo sát, loại body, scheme Authorization, state/actor pairs); giữ nguyên từng variant và ghi rõ variant nào TBD. Request chaining dùng TC-API02-005 để hủy rồi thử lại cùng đơn, có checkpoint trước/sau từng request.
- Trước khi Execute cần fixture tối thiểu: User U1/U2, Admin, đơn độc lập mỗi trạng thái cần thiết, cặp owner/non-owner, trạng thái trước/sau có nguồn xác minh độc lập và cleanup/reset an toàn. Không có script hay fixture API02 trong phạm vi hiện tại.
- Không có test nào đã chạy. “XĐ” chỉ nói oracle nghiệp vụ có căn cứ, không phải PASS hay sẵn sàng Execute; response status/schema và khả năng fixture vẫn có thể TBD.

## 8. Bước 7 — Quality Check

| Hạng mục | Kết quả QC |
|---|---|
| Số case | 35, IDs liên tục `TC-API02-001`–`TC-API02-035`. |
| Trùng lặp | Không phát hiện case trùng mục tiêu. Một số case cùng endpoint nhưng phân biệt state, actor, quyền sở hữu, loại credential hoặc mục tiêu quan sát. |
| Oracle | 15 case có hậu điều kiện nghiệp vụ xác định (**XĐ**); 20 case còn policy/schema/input semantics chưa đủ căn cứ (**TBD**). Các case XĐ vẫn để status/schema không quy định ở dạng TBD. |
| DDT/chaining | Có các nhóm DDT và chaining được ghi trong từng case; không tính variant là case riêng nếu cùng mục tiêu. |
| BVA | Không tuyên bố đạt BVA số học vì đặc tả không định nghĩa miền/biên của `id` hoặc body. Các giá trị lạ là exploratory. |
| Traceability | Mỗi case truy về FR-10, SEC-02/03/05, hoặc ghi rõ exploratory gap; SEC không liên quan được ghi riêng trong analysis. |
| Request headers | Quy ước `X-Student-Id: 23120274` áp dụng cho request mục tiêu và mọi request hỗ trợ. |
| Response/schema | Không tự đặt status code, schema hay message. |
| Khả năng thực thi | Chưa xác nhận fixture/reset/independent readback. Không có case nào được tuyên bố đã Execute hoặc Human-audited. |
| Handoff | Bàn giao nguyên bản AI-generated cho Human Audit; không phân loại VALID/INVALID/INCOMPLETE thay sinh viên. |

### Khoảng trống đặc tả ưu tiên hỏi trong Human Audit

1. `shipping` được gọi là “chỉ Admin có thể thao tác”, nhưng sơ đồ không có `shipping→canceled`; Admin dùng endpoint nào và có được hủy ở trạng thái này không?
2. Có cho phép User/Admin hủy đơn không thuộc User gọi API? `PUT /api/orders/:id/cancel` có role policy riêng không?
3. Hủy lặp ở `canceled` phải trả gì và có bảo đảm trạng thái không đổi không?
4. Định dạng/miền của `id`, body có bị bỏ qua hay cấm, query dư và malformed JSON được xử lý thế nào?
5. Success/error status, Content-Type, schema và message contract là gì?
6. Đơn trạng thái cần kiểm thử được tạo, reset và xác minh bằng nguồn nào trên disposable SUT?

