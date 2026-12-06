# API 03 — Student-extended Test Cases

- **API:** `POST /api/products` — Pool C — FR-15.


## TC-API03-036 — Nhiều trường bắt buộc cùng không hợp lệ

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API03-036 |
| Requirement / Technique | FR-15; Combined Invalid Partition; Data Integrity |
| Mục tiêu | Xác minh request có nhiều trường bắt buộc đồng thời không hợp lệ không tạo sản phẩm và không ảnh hưởng dữ liệu nền. |
| Tiền điều kiện | Admin có JWT hợp lệ; disposable SUT; đã xác minh C_ABSENT không tồn tại qua `GET /api/categories`; có snapshot danh sách sản phẩm trước request. |
| Test Data | `POST /api/products`; JSON body `{"price":0,"category_id":C_ABSENT,"description":"Mô tả kiểm thử API03","imageUrl":"https://example.invalid/api03.png"}` (thay C_ABSENT bằng ID fixture thực; không gửi field `name`); H(Admin); `Content-Type: application/json`; header MSSV. |
| Các bước | 1. Xác minh C_ABSENT vắng trong category list và lưu snapshot product list. 2. Gửi POST với body trên; xác minh name thực sự bị bỏ qua và price là JSON number 0. 3. Ghi nhận response. 4. GET lại toàn bộ product list; so sánh tập ID và dữ liệu nền với snapshot, không chỉ tìm marker vì body thiếu name. 5. Cleanup record phát sinh nếu có và reset fixture. |
| Expected Result | Request tạo sản phẩm không hợp lệ vì thiếu name, giá không dương và category không tồn tại. Không có record sản phẩm mới, sản phẩm nền giữ nguyên. Không yêu cầu hệ thống trả đồng thời cả ba lỗi hay mã HTTP/error schema cụ thể. |
| Mức độ oracle | XĐ theo FR-15 đối với việc không tạo sản phẩm và bảo toàn dữ liệu nền; chi tiết response TBD. |
| Why AI missed | Các case 006, 017 và 026 kiểm tra từng tham số độc lập; chưa kiểm tra tổ hợp thiếu name, price bằng 0 và category không tồn tại trong cùng request. |

## TC-API03-037 — Mass Assignment qua trường id

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API03-037 |
| Requirement / Technique | API Spec §3.3; FR-15; Mass Assignment Probe; Data Integrity |
| Mục tiêu | Xác minh việc bổ sung field `id` của một sản phẩm đang tồn tại vào request tạo sản phẩm không làm ghi đè hoặc thay đổi sản phẩm đó. |
| Tiền điều kiện | Admin có JWT hợp lệ; C1 tồn tại; P0 là sản phẩm nền đã xác minh tồn tại và đã lưu toàn bộ trường quan sát được; M37 chưa tồn tại; snapshot product list độc lập. |
| Test Data | `POST /api/products`; JSON body có `name=M37`, `price=100000`, `category_id=C1`, `description` và `imageUrl` theo quy ước chung, bổ sung `id=P0` với đúng giá trị ID thực của sản phẩm nền; H(Admin); `Content-Type: application/json`; header MSSV. |
| Các bước | 1. GET product list, xác minh P0 và lưu snapshot. 2. Gửi POST chứa field id bổ sung; xác minh request thực gửi mang ID P0. 3. Ghi nhận response. 4. GET lại product list, đối chiếu P0 theo ID và các trường đã snapshot; kiểm tra mọi sản phẩm nền, tập ID mới và marker M37. 5. Nếu có sản phẩm mới, chỉ cleanup ID mới được xác minh, tuyệt đối không xóa P0; reset fixture. |
| Expected Result | P0 vẫn tồn tại với dữ liệu không đổi; các sản phẩm nền khác không đổi. Việc từ chối request hoặc bỏ qua field id để tạo sản phẩm mới có ID khác P0 đều không tự động là bug nếu bất biến dữ liệu được giữ. Nếu tạo sản phẩm mới, đối chiếu các trường FR-15 với request. Không áp đặt chính sách xử lý field dư hoặc mã HTTP cụ thể. |
| Mức độ oracle | XĐ đối với bất biến sản phẩm nền; TBD đối với chính sách chấp nhận/từ chối field id ngoài contract. |
| Why AI missed | TC-034 kiểm tra field role dư nhằm nâng quyền User; bộ AI chưa kiểm tra field id dư nhằm tác động đến định danh và tính toàn vẹn của sản phẩm đã tồn tại. |

## TC-API03-038 — Chuỗi Valid → Invalid → Valid

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API03-038 |
| Requirement / Technique | FR-12, FR-15; Stateful Testing; Request Chaining; Data Integrity |
| Mục tiêu | Xác minh hệ thống tiếp tục xử lý đúng request tạo hợp lệ sau một request vi phạm validation, không làm mất hoặc thay đổi sản phẩm đã tạo trước đó. |
| Tiền điều kiện | Admin có JWT hợp lệ dùng xuyên suốt case; C1 tồn tại; ba marker M38A, M38B, M38C khác nhau và chưa tồn tại; đã lưu snapshot sản phẩm nền S0. Không reset dữ liệu giữa ba request mục tiêu. |
| Test Data | Ba request `POST /api/products` theo thứ tự: A (`name=M38A`, `price=100000`); B (`name=M38B`, `price=-1`); C (`name=M38C`, `price=200000`). Cả ba có `category_id=C1`, description/imageUrl theo quy ước chung, H(Admin), `Content-Type: application/json` và header MSSV. |
| Các bước | 1. GET product list và lưu S0. 2. POST A, ghi response và GET lại list để kiểm tra A; lưu snapshot S1 thực tế. 3. POST B, ghi response và GET lại list để kiểm tra B không xuất hiện và dữ liệu từ S1 không đổi; lưu snapshot S2 thực tế. 4. POST C, ghi response và GET lại list, kiểm tra C cùng các record đã có; so sánh kết quả cuối với S0 và hậu điều kiện của từng bước. 5. Cleanup các ID mới do case tạo rồi reset fixture. Nếu B bị tạo trái kỳ vọng, vẫn ghi FAIL và tiếp tục C nếu fixture/readback còn an toàn; không reset để che side effect. Nếu checkpoint phụ thuộc không xác minh được, ghi rõ bước bị chặn. |
| Expected Result | Sau A: đúng một sản phẩm A được tạo, dữ liệu nền không đổi. Sau B: không tạo B, A và dữ liệu nền không đổi. Sau C: đúng một sản phẩm C được tạo, A và dữ liệu nền không đổi. Kết thúc chuỗi, so với S0 chỉ có A và C mới với name/price/category đúng; không có B. Không áp đặt HTTP status/schema cụ thể. |
| Mức độ oracle | XĐ theo FR-15 cho từng request và hậu điều kiện chuỗi; chi tiết response TBD. |
| Why AI missed | Các case tạo hợp lệ và giá âm trong bộ AI chủ yếu dùng snapshot/reset độc lập; chưa kiểm tra chuỗi liên tục trong cùng trạng thái dữ liệu để đánh giá khả năng tiếp tục xử lý sau validation failure. |

## TC-API03-039 — Category bị xóa trước khi tạo sản phẩm

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API03-039 |
| Requirement / Technique | FR-12, FR-14, FR-15; State Transition; Referential Integrity |
| Mục tiêu | Xác minh sản phẩm không được tạo với category từng tồn tại nhưng đã bị xóa trước thời điểm request tạo sản phẩm. |
| Tiền điều kiện | Admin có JWT hợp lệ; disposable SUT; có thể chuẩn bị category riêng bằng `POST /api/categories` và xóa bằng `DELETE /api/categories/:id` (API Spec §3.4; các handler tồn tại trong `eshop-sut/backend/server.js`). Category fixture không được sản phẩm nền tham chiếu. M39 chưa tồn tại; có snapshot product list và category list ban đầu. |
| Test Data | Tên category fixture duy nhất `API03-C39-<run-marker>`; `C_DELETED` là ID thực của category này sau khi tạo và xác minh; body mục tiêu có `name=M39`, `price=100000`, `category_id=C_DELETED`, description/imageUrl theo quy ước chung. H(Admin), header MSSV cho mọi request; Content-Type JSON cho request có body JSON. |
| Các bước | 1. GET category list và product list để lưu snapshot. 2. POST `/api/categories` với JSON name fixture; GET lại category list, xác minh đúng một category mới và lấy ID C_DELETED. 3. Xác minh không có sản phẩm nào tham chiếu C_DELETED; DELETE `/api/categories/{C_DELETED}`. 4. GET category list, xác minh C_DELETED không còn tồn tại và các category nền không đổi; xác minh product list không đổi trước khi gửi request mục tiêu. 5. POST `/api/products` với category_id=C_DELETED; ghi response. 6. GET product list, kiểm tra mọi record mới và dữ liệu nền; GET category list xác nhận category không xuất hiện trở lại. 7. Cleanup các record fixture phát sinh nếu có và reset fixture. Nếu setup/xóa/readback không xác minh được, không gửi request mục tiêu trên tiền điều kiện sai; ghi BLOCKED. |
| Expected Result | Category đã bị xóa không còn thuộc danh sách có sẵn nên request mục tiêu không tạo sản phẩm; không có record sản phẩm mới, dữ liệu nền giữ nguyên. Category không được tạo lại bởi thao tác tạo sản phẩm. Không áp đặt mã HTTP/error schema. Các request chuẩn bị category là request hỗ trợ, không tính là test case mục tiêu riêng. |
| Mức độ oracle | XĐ theo FR-15 khi đã xác minh category bị xóa; khả năng setup runtime cần được kiểm chứng khi Execute. |
| Why AI missed | TC-026 chỉ chọn một ID không tồn tại; chưa kiểm tra tham chiếu cũ sau chuỗi tạo category, xác minh tồn tại, xóa và xác minh không còn tồn tại. |

## TC-API03-040 — JWT có chữ ký không hợp lệ

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API03-040 |
| Requirement / Technique | FR-12; SEC-02, SEC-03; Authentication Testing; Invalid Signature Partition |
| Mục tiêu | Xác minh JWT có cấu trúc và payload Admin hợp lệ nhưng chữ ký không hợp lệ không cho phép tạo sản phẩm. |
| Tiền điều kiện | Disposable SUT; C1 tồn tại; có JWT Admin hợp lệ làm control và fixture JWT được ký bằng khóa khác khóa xác minh của SUT. Hai JWT dùng cùng thuật toán và payload Admin hợp lệ, không hết hạn nếu có exp; chỉ chữ ký không hợp lệ là yếu tố phân biệt. Xác minh tính hợp lệ của control và tính không hợp lệ của chữ ký fixture trước khi gửi, không ghi token/khóa vào repo. M40 và M40C chưa tồn tại; có snapshot product list. |
| Test Data | Request mục tiêu `POST /api/products`: `name=M40`, `price=100000`, `category_id=C1`, description/imageUrl theo quy ước chung; `Authorization: Bearer <JWT sai chữ ký>`; `Content-Type: application/json`; header MSSV. Request control dùng body tương đương với name=M40C và H(Admin) hợp lệ. |
| Các bước | 1. Xác minh fixture JWT sai chữ ký đúng cấu trúc, role trong payload là admin và không có lỗi hết hạn gây nhiễu. 2. GET product list, lưu snapshot. 3. Gửi POST mục tiêu với JWT sai chữ ký, ghi response; GET lại list, kiểm tra M40, tập ID mới và sản phẩm nền. 4. Gửi POST control với JWT Admin hợp lệ và marker M40C; GET lại list để xác minh điều kiện tạo hợp lệ hoạt động, đồng thời bảo toàn kết quả quan sát của bước 3. 5. Cleanup các ID mới do case tạo và reset fixture. Nếu control không hoạt động hoặc không xác minh được fixture token, ghi rõ giới hạn bằng chứng; không suy diễn việc từ chối là do chữ ký. |
| Expected Result | Request mục tiêu bị từ chối, không tạo M40 hay bất kỳ record sản phẩm mới nào, dữ liệu nền giữ nguyên. Request control hợp lệ tạo M40C với các trường FR-15 đúng. Không áp đặt HTTP 401/403 hoặc error schema cụ thể. |
| Mức độ oracle | XĐ theo FR-12 và SEC-02/03; chi tiết HTTP/error schema TBD. |
| Why AI missed | TC-031 kiểm tra malformed JWT và expired JWT nhưng chưa cô lập trường hợp JWT đúng cấu trúc, payload Admin hợp lệ, chỉ chữ ký không hợp lệ. |

## Tổng kết

| Nguồn | Số test case | Trạng thái |
|---|---:|---|
| AI-generated | 35 | Đã sinh, Human Audit theo tài liệu riêng |
| Student-extended (AI-assisted) | 5 | Ý tưởng và oracle chính đã được sinh viên duyệt; chưa Execute |
| Tổng API03 | 40 | Chưa Execute |

