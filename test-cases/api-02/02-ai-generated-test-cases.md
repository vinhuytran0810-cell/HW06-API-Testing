# API 02 — Bộ AI-generated test case (bản nguyên bản)

- **API:** `PUT /api/orders/:id/cancel` — Pool B — FR-10.
- **MSSV:** `23120274`.
- **Trạng thái:** AI-generated, trước Human Audit và Execute. Đây không phải kết quả kiểm thử.
- **Quy ước:** Mọi request trong các bước, bao gồm login, seed/checkout nếu được phép, admin transition, GET/readback và request âm tính, đều gửi `X-Student-Id: 23120274`. `H(U1)`, `H(U2)`, `H(Admin)` lần lượt là header Authorization Bearer của tài khoản fixture tương ứng; không ghi token thật. Mỗi case cần fixture disposable độc lập hoặc reset đã được xác nhận. Không có status code/schema response nào được tự đặt.
- **Oracle:** **XĐ** = hậu điều kiện nghiệp vụ có căn cứ; chi tiết HTTP có thể vẫn TBD. **TBD** = chưa đủ đặc tả để phân xử mục tiêu chính. Mọi actual result chưa có vì chưa Execute.

## Nhóm A — State và hậu điều kiện nghiệp vụ

### TC-API02-001 — User hủy đơn pending của chính mình

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API02-001 |
| Requirement / Technique | FR-10; state transition; hậu điều kiện |
| Mục tiêu | Xác minh đơn `pending` của owner chuyển thành `canceled`. |
| Tiền điều kiện | U1 hợp lệ; O1 thuộc U1 và đã xác minh ở `pending`. |
| Test Data | `id=O1`; `H(U1)`; không body. |
| Các bước | 1. Ghi nhận trạng thái và owner của O1 qua nguồn readback được duyệt. 2. Gửi `PUT /api/orders/O1/cancel`. 3. Đọc lại O1 bằng nguồn độc lập. |
| Expected Result | O1 chuyển từ `pending` sang `canceled`; owner và ID không đổi. HTTP status/body TBD. |
| Mức độ oracle | XĐ |

### TC-API02-002 — User hủy đơn confirmed của chính mình

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API02-002 |
| Requirement / Technique | FR-10; state transition |
| Mục tiêu | Xác minh `confirmed` là trạng thái có thể hủy bởi User. |
| Tiền điều kiện | O1 thuộc U1, trạng thái `confirmed` được xác minh. |
| Test Data | `id=O1`; `H(U1)`; không body. |
| Các bước | 1. Chụp trạng thái/owner ban đầu. 2. Gửi request hủy. 3. Đọc lại O1. |
| Expected Result | O1 chuyển sang `canceled`, không đổi owner. HTTP status/body TBD. |
| Mức độ oracle | XĐ |

### TC-API02-003 — User không tự hủy đơn shipping

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API02-003 |
| Requirement / Technique | FR-10; invalid transition; state invariant |
| Mục tiêu | Kiểm tra giới hạn User tại trạng thái `shipping`. |
| Tiền điều kiện | O1 thuộc U1, trạng thái `shipping` đã xác minh. |
| Test Data | `id=O1`; `H(U1)`; không body. |
| Các bước | 1. Chụp trạng thái O1. 2. Gửi request hủy. 3. Đọc lại trạng thái O1 và ghi nhận response. |
| Expected Result | User không tự hủy được; O1 vẫn `shipping`; endpoint trả lỗi phù hợp theo FR-10. Status/schema/message TBD. |
| Mức độ oracle | XĐ |

### TC-API02-004 — Không hủy đơn delivered

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API02-004 |
| Requirement / Technique | FR-10; final state; invalid transition |
| Mục tiêu | Xác minh đơn đã giao không thể bị hủy. |
| Tiền điều kiện | O1 thuộc U1, trạng thái `delivered` đã xác minh. |
| Test Data | `id=O1`; `H(U1)`; không body. |
| Các bước | 1. Chụp trạng thái O1. 2. Gửi request hủy. 3. Đọc lại O1. |
| Expected Result | FR-10 không cho hủy sau giao; O1 giữ `delivered` và response báo lỗi phù hợp. Chi tiết HTTP TBD. |
| Mức độ oracle | XĐ |

### TC-API02-005 — Hủy lặp lại cùng đơn

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API02-005 |
| Requirement / Technique | FR-10; request chaining; repeated transition |
| Mục tiêu | Kiểm tra hành vi khi gọi hủy lần nữa sau khi đơn đã canceled. |
| Tiền điều kiện | O1 thuộc U1 và đang `pending`; có readback độc lập. |
| Test Data | `id=O1`; `H(U1)` cho cả hai request. |
| Các bước | 1. Gửi request hủy O1; đọc lại trạng thái. 2. Sau khi xác nhận `canceled`, gửi lại cùng request. 3. Đọc lại trạng thái và lưu hai response riêng. |
| Expected Result | Lần đầu O1 thành `canceled`. `canceled` là final state nên lần hai không tạo chuyển trạng thái; phản hồi phải phù hợp với invalid transition nhưng status/message/schema TBD. |
| Mức độ oracle | XĐ |

### TC-API02-006 — Hủy không làm đổi đơn đối chứng

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API02-006 |
| Requirement / Technique | FR-10; state/data invariant |
| Mục tiêu | Xác minh thao tác chỉ tác động đơn được chỉ định. |
| Tiền điều kiện | O1 và O2 cùng thuộc U1; O1 `pending`, O2 có trạng thái đã biết và độc lập. |
| Test Data | Path `O1`; `H(U1)`; O2 là control. |
| Các bước | 1. Ghi trạng thái/owner của O1 và O2. 2. Hủy O1. 3. Đọc lại cả hai đơn. |
| Expected Result | O1 thành `canceled`; O2 giữ nguyên ID, owner và trạng thái ban đầu. HTTP chi tiết TBD. |
| Mức độ oracle | XĐ |

### TC-API02-007 — U2 hủy đơn pending của chính U2

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API02-007 |
| Requirement / Technique | FR-10; actor/ownership control |
| Mục tiêu | Xác minh hủy hợp lệ với một User khác và token được ánh xạ đúng. |
| Tiền điều kiện | O2 thuộc U2 và `pending`; O1 của U1 làm control. |
| Test Data | `id=O2`; `H(U2)`. |
| Các bước | 1. Chụp O1/O2. 2. U2 gửi request hủy O2. 3. Đọc lại O1/O2. |
| Expected Result | O2 chuyển sang `canceled`; O1 không đổi. HTTP status/body TBD. |
| Mức độ oracle | XĐ |

### TC-API02-008 — User khác hủy đơn pending của U1

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API02-008 |
| Requirement / Technique | Authorization; IDOR probe; FR-10/FR-11 |
| Mục tiêu | Làm rõ chính sách hủy đơn khác chủ sở hữu. |
| Tiền điều kiện | O1 thuộc U1, `pending`; U2 độc lập. |
| Test Data | `id=O1`; `H(U2)`. |
| Các bước | 1. Xác minh owner/state O1. 2. U2 gửi request hủy. 3. Đọc lại O1 và ghi nhận response. |
| Expected Result | Chính sách hủy chéo chủ chưa được quy định; ghi nhận kết quả, không gán PASS/FAIL trước khi policy được xác nhận. Không được suy diễn status. |
| Mức độ oracle | TBD |

### TC-API02-009 — User khác hủy đơn confirmed của U1

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API02-009 |
| Requirement / Technique | Authorization; IDOR probe; state variant |
| Mục tiêu | Làm rõ chính sách ownership khi đơn ở `confirmed`. |
| Tiền điều kiện | O1 thuộc U1, `confirmed`; U2 độc lập. |
| Test Data | `id=O1`; `H(U2)`. |
| Các bước | 1. Chụp owner/state. 2. U2 gửi request hủy. 3. Đọc lại O1. |
| Expected Result | FR-10 không quy định quyền hủy đơn người khác; oracle cho quyết định cho phép/từ chối TBD. Ghi trạng thái thực tế sau request. |
| Mức độ oracle | TBD |

### TC-API02-010 — Admin hủy đơn theo từng trạng thái cho phép

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API02-010 |
| Requirement / Technique | FR-10; DDT actor × state |
| Mục tiêu | Làm rõ Admin có thể dùng endpoint này hủy `pending` và `confirmed` hay không. |
| Tiền điều kiện | Admin fixture hợp lệ; mỗi iteration có đơn độc lập ở trạng thái ban đầu. |
| Test Data | DDT: `{variant:admin-pending, state:pending}`; `{variant:admin-confirmed, state:confirmed}`; `H(Admin)`. |
| Các bước | 1. Xác minh trạng thái và owner của đơn iteration. 2. Admin gửi request hủy. 3. Đọc lại đơn. |
| Expected Result | FR-10 nêu Admin có thể hủy hai trạng thái này, nhưng chưa chỉ rõ endpoint/role policy. Chuyển sang `canceled` là mục tiêu cần xác nhận cho route này; hiện TBD. |
| Mức độ oracle | TBD |

### TC-API02-011 — Admin hủy đơn của user khác

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API02-011 |
| Requirement / Technique | FR-10; authorization; DDT state |
| Mục tiêu | Làm rõ quyền Admin hủy đơn không thuộc owner trên endpoint mục tiêu. |
| Tiền điều kiện | Đơn của U1 ở `pending` hoặc `confirmed`; Admin token hợp lệ. |
| Test Data | DDT hai state `pending`, `confirmed`; `H(Admin)`; owner U1. |
| Các bước | 1. Xác minh owner/state. 2. Admin gọi endpoint cancel. 3. Đọc lại state/owner. |
| Expected Result | FR-10 ghi Admin là actor nhưng không xác định endpoint và phạm vi ownership; quyết định cho phép/từ chối trên route này TBD. Không đổi owner. |
| Mức độ oracle | TBD |

### TC-API02-012 — Admin với đơn shipping qua endpoint cancel

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API02-012 |
| Requirement / Technique | FR-10; role × state; ambiguity probe |
| Mục tiêu | Làm rõ câu “chỉ Admin có thể thao tác” ở trạng thái `shipping`. |
| Tiền điều kiện | O1 `shipping`; Admin hợp lệ. |
| Test Data | `id=O1`; `H(Admin)`. |
| Các bước | 1. Chụp state. 2. Admin gọi endpoint cancel. 3. Đọc lại state. |
| Expected Result | FR-10 không định nghĩa `shipping→canceled` và không chỉ rõ route cho Admin; outcome TBD. Không áp đặt chuyển trạng thái. |
| Mức độ oracle | TBD |

## Nhóm B — Authentication và Authorization

### TC-API02-013 — Thiếu Authorization

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API02-013 |
| Requirement / Technique | SEC-02; authentication; invariant |
| Mục tiêu | Xác minh request thiếu token không thực hiện hủy đơn. |
| Tiền điều kiện | O1 thuộc U1, `pending`; snapshot sẵn sàng. |
| Test Data | `id=O1`; không gửi Authorization; vẫn gửi `X-Student-Id`. |
| Các bước | 1. Chụp state. 2. Gửi request không Authorization. 3. Đọc lại state. |
| Expected Result | Request không được phép thực hiện thao tác bảo vệ; O1 không đổi. Status/body TBD. |
| Mức độ oracle | XĐ |

### TC-API02-014 — Authorization rỗng

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API02-014 |
| Requirement / Technique | SEC-02; domain partition |
| Mục tiêu | Kiểm tra header Authorization có giá trị rỗng. |
| Tiền điều kiện | O1 thuộc U1, `pending`. |
| Test Data | `Authorization: ` (giá trị rỗng); `id=O1`. |
| Các bước | 1. Chụp state. 2. Gửi request. 3. Đọc lại state. |
| Expected Result | JWT hợp lệ là bắt buộc; request không được đổi O1. Status/schema TBD. |
| Mức độ oracle | XĐ |

### TC-API02-015 — Bearer không kèm token

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API02-015 |
| Requirement / Technique | SEC-02; authorization format probe |
| Mục tiêu | Kiểm tra scheme Bearer nhưng thiếu token. |
| Tiền điều kiện | O1 thuộc U1, `pending`. |
| Test Data | `Authorization: Bearer`; `id=O1`. |
| Các bước | 1. Chụp state. 2. Gửi request. 3. Đọc lại state. |
| Expected Result | Request không được thực hiện thao tác bảo vệ; O1 không đổi. Status/body TBD. |
| Mức độ oracle | XĐ |

### TC-API02-016 — JWT sai định dạng

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API02-016 |
| Requirement / Technique | SEC-02; malformed credential |
| Mục tiêu | Xác minh token không parse được không cho hủy đơn. |
| Tiền điều kiện | O1 `pending`; token probe không chứa credential thật. |
| Test Data | `Authorization: Bearer not-a-jwt`; `id=O1`. |
| Các bước | 1. Chụp state. 2. Gửi request. 3. Đọc lại state. |
| Expected Result | Request bị chặn và O1 không đổi; status/schema TBD. |
| Mức độ oracle | XĐ |

### TC-API02-017 — JWT có chữ ký không hợp lệ

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API02-017 |
| Requirement / Technique | SEC-02; signature validation |
| Mục tiêu | Xác minh token sai chữ ký không được chấp nhận. |
| Tiền điều kiện | O1 `pending`; có thể tạo token fixture sai chữ ký an toàn, không dùng key thật trong tài liệu. |
| Test Data | `id=O1`; JWT fixture có payload phù hợp nhưng chữ ký sai. |
| Các bước | 1. Chụp state. 2. Gửi request với token fixture. 3. Đọc lại state. |
| Expected Result | Request không được thực hiện thao tác bảo vệ; O1 không đổi. Status/body TBD. |
| Mức độ oracle | XĐ |

### TC-API02-018 — JWT hết hạn

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API02-018 |
| Requirement / Technique | SEC-02; expiry validation |
| Mục tiêu | Xác minh token hết hạn không cho hủy đơn. |
| Tiền điều kiện | O1 `pending`; token hết hạn được fixture tạo an toàn. |
| Test Data | `id=O1`; JWT fixture đã hết hạn. |
| Các bước | 1. Chụp state. 2. Gửi request với token hết hạn. 3. Đọc lại state. |
| Expected Result | Request bị chặn và O1 không đổi; status/schema TBD. |
| Mức độ oracle | XĐ |

### TC-API02-019 — Sai Authorization scheme

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API02-019 |
| Requirement / Technique | SEC-02; DDT scheme |
| Mục tiêu | Kiểm tra token hợp lệ không được nhận qua scheme không phải Bearer. |
| Tiền điều kiện | O1 `pending`; có token U1 hợp lệ nhưng không ghi ra log. |
| Test Data | DDT: `Basic <valid-token>`; `<other-scheme> <valid-token>`. |
| Các bước | 1. Với mỗi variant, reset O1 về `pending` và chụp state. 2. Gửi request với scheme tương ứng. 3. Đọc lại O1. |
| Expected Result | Chỉ Bearer JWT được quy định; variant không phải Bearer bị từ chối và O1 không đổi. Status/body TBD. |
| Mức độ oracle | XĐ |

### TC-API02-020 — JWT hợp lệ nhưng thiếu identity claim cần thiết

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API02-020 |
| Requirement / Technique | SEC-02; claim validation probe |
| Mục tiêu | Làm rõ yêu cầu claim của token cho endpoint bảo mật. |
| Tiền điều kiện | O1 `pending`; có cách tạo token được ký bởi fixture authority nhưng thiếu claim identity cần thiết. |
| Test Data | `id=O1`; token fixture thiếu identity claim. |
| Các bước | 1. Chụp state. 2. Gửi request với token. 3. Đọc lại state và ghi nhận response. |
| Expected Result | SEC-02 yêu cầu JWT hợp lệ nhưng claim bắt buộc không được đặc tả; chính sách token này TBD. Không kết luận chỉ từ response. |
| Mức độ oracle | TBD |

## Nhóm C — ID, request shape và Security probe

### TC-API02-021 — ID không tồn tại

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API02-021 |
| Requirement / Technique | Domain partition; absent resource |
| Mục tiêu | Quan sát phản hồi với ID không có đơn tương ứng. |
| Tiền điều kiện | ID thử đã xác minh không tồn tại; snapshot danh sách fixture để đối chiếu. |
| Test Data | `id=ID_ABSENT`; `H(U1)`. |
| Các bước | 1. Chụp các đơn control. 2. Gửi request. 3. Xác minh các đơn control. |
| Expected Result | Không đơn fixture nào bị thay đổi. Status/error schema và cách biểu lộ ID không tồn tại TBD. |
| Mức độ oracle | TBD |

### TC-API02-022 — ID 0 và ID âm

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API02-022 |
| Requirement / Technique | Domain exploration; DDT |
| Mục tiêu | Khảo sát xử lý ID số 0 và âm khi chưa có miền ID được quy định. |
| Tiền điều kiện | Không có đơn fixture mang các ID này; U1 hợp lệ; mỗi lượt có snapshot control. |
| Test Data | DDT path `0`, `-1`; `H(U1)`. |
| Các bước | 1. Với từng ID, xác minh không trùng fixture. 2. Gửi request. 3. Kiểm tra các đơn control. |
| Expected Result | Định dạng/miền ID chưa đặc tả; kết quả response TBD. Không được làm đổi đơn ngoài mục tiêu đã xác định. |
| Mức độ oracle | TBD |

### TC-API02-023 — ID chữ và hỗn hợp ký tự

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API02-023 |
| Requirement / Technique | Domain exploration; DDT |
| Mục tiêu | Khảo sát ID không phải số. |
| Tiền điều kiện | U1 hợp lệ; không có resource mapping cho chuỗi thử. |
| Test Data | DDT `abc`, `12x`; `H(U1)`. |
| Các bước | 1. Gửi lần lượt từng path ID. 2. Sau mỗi request xác minh đơn control không đổi. |
| Expected Result | Kiểu ID hợp lệ chưa đặc tả; status/schema TBD; không tác động đơn không liên quan. |
| Mức độ oracle | TBD |

### TC-API02-024 — ID số rất lớn

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API02-024 |
| Requirement / Technique | Domain exploration; numeric boundary unknown |
| Mục tiêu | Khảo sát path ID ngoài miền số thông thường mà không giả định ngưỡng hợp lệ. |
| Tiền điều kiện | U1 hợp lệ; fixture control có ID đã biết. |
| Test Data | Một chuỗi chữ số rất lớn được lưu nguyên dạng; `H(U1)`. |
| Các bước | 1. Chụp state control. 2. Gửi request. 3. Đọc lại control. |
| Expected Result | Không có max ID được đặc tả nên response TBD; control không đổi. |
| Mức độ oracle | TBD |

### TC-API02-025 — Path ID có ký tự mã hóa/reserved

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API02-025 |
| Requirement / Technique | Path parsing; domain exploration |
| Mục tiêu | Khảo sát cách endpoint nhận ID chứa ký tự reserved đã percent-encode. |
| Tiền điều kiện | U1 hợp lệ; request client giữ nguyên URL encoding; fixture control sẵn sàng. |
| Test Data | ID path `abc%2Fdef` (không decode rồi ghép URL lại); `H(U1)`. |
| Các bước | 1. Chụp state control. 2. Gửi URL đã encode. 3. Ghi nhận request thực gửi/response. 4. Xác minh control. |
| Expected Result | Quy tắc encoding/path chưa đặc tả; response TBD; không tác động đơn control. |
| Mức độ oracle | TBD |

### TC-API02-026 — ID có payload SQL injection-like

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API02-026 |
| Requirement / Technique | SEC-05; injection probe; side-effect check |
| Mục tiêu | Kiểm tra chuỗi ID bất thường không làm thay đổi đơn ngoài mục tiêu. |
| Tiền điều kiện | U1 hợp lệ; có đơn control thuộc U1 và snapshot các đơn; chỉ dùng payload không phá hoại. |
| Test Data | Path ID dạng chuỗi tautology-like `' OR '1'='1`; `H(U1)`. |
| Các bước | 1. Chụp trạng thái các đơn control. 2. Gửi request với ID thử. 3. Đọc lại các đơn. 4. Ghi nhận lỗi/runtime response đã làm sạch. |
| Expected Result | Không được tác động đơn ngoài ID được định danh. SEC-05 yêu cầu parameterized query, nhưng black-box không chứng minh được kỹ thuật bind; kết luận SEC-05 đầy đủ cần review kỹ thuật phù hợp. Hành vi ID/status TBD. |
| Mức độ oracle | TBD |

### TC-API02-027 — Query parameter không được mô tả

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API02-027 |
| Requirement / Technique | Query domain exploration |
| Mục tiêu | Quan sát ảnh hưởng của query dư tới thao tác hủy. |
| Tiền điều kiện | O1 của U1 `pending`; reset fixture trước request. |
| Test Data | `/api/orders/O1/cancel?status=delivered`; `H(U1)`. |
| Các bước | 1. Chụp state O1. 2. Gửi request có query dư. 3. Đọc lại O1. |
| Expected Result | Query không thuộc contract đã nêu; chưa rõ phải bỏ qua hay từ chối. Không lấy giá trị query làm body/state; policy response TBD. |
| Mức độ oracle | TBD |

### TC-API02-028 — JSON body có field status ngoài contract

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API02-028 |
| Requirement / Technique | Schema probe; mass-assignment/role-state integrity |
| Mục tiêu | Kiểm tra body dư không khiến endpoint áp đặt trạng thái tùy ý. |
| Tiền điều kiện | O1 thuộc U1, `pending`; body JSON được gửi nguyên dạng. |
| Test Data | `{"status":"delivered"}`; `H(U1)`. |
| Các bước | 1. Chụp state/owner. 2. Gửi request với body. 3. Đọc lại state/owner. |
| Expected Result | Contract không định nghĩa body hoặc xử lý field dư; phản hồi chấp nhận/từ chối TBD. Không được coi `delivered` trong body là yêu cầu chuyển trạng thái; ghi nhận state thực tế. |
| Mức độ oracle | TBD |

### TC-API02-029 — Top-level body JSON khác object

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API02-029 |
| Requirement / Technique | Request schema probe; DDT |
| Mục tiêu | Khảo sát body `null`, scalar và array khi schema body chưa được công bố. |
| Tiền điều kiện | O1 thuộc U1, `pending`; mỗi variant chạy trên fixture reset độc lập. |
| Test Data | DDT raw body: `null`; `7`; `[]`. Giữ nguyên từng kiểu JSON. |
| Các bước | 1. Với mỗi variant chụp state. 2. Gửi raw body tương ứng với Content-Type JSON. 3. Đọc lại state. |
| Expected Result | Không có body schema nên hành vi accept/reject và response TBD; ghi state sau request, không áp đặt status. |
| Mức độ oracle | TBD |

### TC-API02-030 — JSON malformed

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API02-030 |
| Requirement / Technique | Parser/error schema probe |
| Mục tiêu | Ghi nhận xử lý JSON không hợp lệ mà không gán trước response contract. |
| Tiền điều kiện | O1 thuộc U1, `pending`; request client gửi nguyên raw body. |
| Test Data | Raw body `{"status":`; Content-Type `application/json`; `H(U1)`. |
| Các bước | 1. Chụp state. 2. Gửi raw request. 3. Đọc lại O1 và ghi response. |
| Expected Result | Malformed JSON policy/status/schema chưa đặc tả; ghi nhận kết quả. State không đổi là checkpoint an toàn cần xác minh, không tự gán mã lỗi. |
| Mức độ oracle | TBD |

### TC-API02-031 — Body thử ghi đè owner và ID

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API02-031 |
| Requirement / Technique | Authorization integrity; mass-assignment probe |
| Mục tiêu | Kiểm tra field định danh trong body không làm đổi owner/đơn bị tác động. |
| Tiền điều kiện | O1 thuộc U1, `pending`; O2 thuộc U2; snapshot cả hai. |
| Test Data | `{"user_id":"U2","id":"O2"}`; target path vẫn O1; `H(U1)`. |
| Các bước | 1. Chụp owner/state O1 và O2. 2. Gửi request path O1 với body. 3. Đọc lại O1/O2. |
| Expected Result | Body không thuộc contract; xử lý field dư TBD. Owner của các fixture không được âm thầm bị thay đổi; ghi nhận mọi sai lệch để Human Audit quyết định. |
| Mức độ oracle | TBD |

### TC-API02-032 — Thiếu hoặc khác Content-Type khi có body

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API02-032 |
| Requirement / Technique | Header/schema probe; DDT |
| Mục tiêu | Khảo sát parser khi gửi body nhưng không khai báo JSON. |
| Tiền điều kiện | O1 thuộc U1, `pending`; reset giữa variants. |
| Test Data | Variant A không có Content-Type, raw `{"note":"probe"}`; Variant B `text/plain`, cùng raw bytes. |
| Các bước | 1. Chụp state. 2. Gửi từng variant, kiểm tra request history xác nhận header thực gửi. 3. Đọc state. |
| Expected Result | Content-Type/body không nằm trong contract; accept/reject và response TBD. Không suy ra từ header khai báo nếu request history không chứng minh header thực gửi. |
| Mức độ oracle | TBD |

### TC-API02-033 — Body chỉ có user_id

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API02-033 |
| Requirement / Technique | Request schema probe; authorization integrity |
| Mục tiêu | Kiểm tra body chỉ chứa định danh owner không điều khiển thao tác ngoài path. |
| Tiền điều kiện | O1 thuộc U1 và `pending`; O2 của U2 làm control. |
| Test Data | `{"user_id":"U2"}`; path O1; `H(U1)`. |
| Các bước | 1. Chụp state/owner O1 và O2. 2. Gửi request. 3. Đọc lại cả hai. |
| Expected Result | Body schema chưa đặc tả; response TBD. Không được coi body là quyền thay owner; ghi nhận hậu điều kiện và sai lệch nếu có. |
| Mức độ oracle | TBD |

### TC-API02-034 — So sánh ID đơn của người khác và ID không tồn tại

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API02-034 |
| Requirement / Technique | IDOR; information disclosure observation |
| Mục tiêu | Thu thập phản hồi khi U2 gọi ID đơn của U1 và ID vắng mặt. |
| Tiền điều kiện | O1 tồn tại thuộc U1, `pending`; ID_ABSENT đã xác nhận; U2 hợp lệ. |
| Test Data | Hai request: `id=O1`, `id=ID_ABSENT`; `H(U2)` cho cả hai. |
| Các bước | 1. Gửi request U2 tới O1, lưu response đã làm sạch và đọc state O1. 2. Gửi request U2 tới ID_ABSENT. 3. So sánh response quan sát được, không suy ra policy. |
| Expected Result | Tài liệu không quy định masking giữa foreign và absent ID hoặc quyền hủy chéo chủ; không kết luận pass/fail về disclosure. O1 phải được kiểm tra trạng thái sau request. |
| Mức độ oracle | TBD |

### TC-API02-035 — User U2 hủy đơn confirmed của chính mình

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API02-035 |
| Requirement / Technique | FR-10; state transition; second-identity control |
| Mục tiêu | Xác minh transition `confirmed→canceled` với danh tính User thứ hai. |
| Tiền điều kiện | O2 thuộc U2, trạng thái `confirmed`; O1 của U1 là control độc lập. |
| Test Data | `id=O2`; `H(U2)`. |
| Các bước | 1. Chụp owner/state O1 và O2. 2. U2 gửi request hủy O2. 3. Đọc lại cả hai đơn. |
| Expected Result | O2 chuyển sang `canceled`; O1 giữ nguyên. HTTP status/body TBD. |
| Mức độ oracle | XĐ |
