# API 02 — Extend

API: `PUT /api/orders/:id/cancel` — FR-10 — MSSV 23120274.


## TC-API02-036 — Hủy trực tiếp đơn đã canceled

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API02-036 |
| Requirement / Technique | FR-10; State Transition; Final State |
| Mục tiêu | Xác minh đơn đã canceled từ trước không thể bị hủy lại, không phụ thuộc kết quả một request hủy trong cùng case. |
| Tiền điều kiện | O1 thuộc U1, trạng thái canceled được chuẩn bị độc lập và xác minh trước test; U1 có JWT hợp lệ. |
| Test Data | `PUT /api/orders/{{O1}}/cancel`; H(U1); không body. |
| Các bước | 1. GET O1, xác minh canceled, ID và owner. 2. Gửi PUT hủy O1. 3. Ghi nhận response và GET lại O1. |
| Expected Result | O1 vẫn canceled, ID và owner không đổi; request hủy lại trả lỗi phù hợp với quy tắc final state/invalid transition của FR-10. Không áp đặt mã HTTP hoặc nội dung lỗi chính xác. |
| Why AI missed | Case 005 hủy lần đầu rồi hủy lại; chưa kiểm tra đơn đã canceled từ fixture độc lập, tránh lỗi ở bước hủy đầu làm mất checkpoint final state. |

## TC-API02-037 — Hai request hủy đồng thời cùng một đơn

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API02-037 |
| Requirement / Technique | FR-10; Concurrency Testing; State/Data Integrity |
| Mục tiêu | Kiểm tra trạng thái cuối và tính toàn vẹn của đơn khi hai request hủy được gửi đồng thời. |
| Tiền điều kiện | O1 thuộc U1, pending; O2 là đơn đối chứng độc lập; hai request dùng cùng JWT U1 hợp lệ. Runner hỗ trợ gửi song song và ghi nhận kết quả từng request. |
| Test Data | Hai PUT giống nhau tới `/api/orders/{{O1}}/cancel`, H(U1), không body. |
| Các bước | 1. GET snapshot O1/O2. 2. Khởi phát cả hai PUT trước khi chờ response của từng request, ghi nhận thời điểm gửi/nhận và response riêng. 3. Chờ cả hai hoàn tất. 4. GET O1/O2 và đối chiếu snapshot. |
| Expected Result | O1 cuối cùng canceled, ID/owner không đổi, O2 không đổi. Ghi nhận riêng hai response; đặc tả chưa quy định kết quả của từng request đồng thời nên không áp đặt đúng một response thành công hoặc một response lỗi. Không khẳng định đã chứng minh race condition nếu chưa có bằng chứng. |
| Why AI missed | Case 005 chỉ hủy tuần tự; chưa thử hai request đang được xử lý trong cùng khoảng thời gian. |

## TC-API02-038 — Kiểm tra tính toàn vẹn dữ liệu đơn sau khi hủy

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API02-038 |
| Requirement / Technique | FR-10, FR-11; API Specification §4.6; Data Integrity |
| Mục tiêu | Xác minh hủy đơn chỉ đổi status, không làm mất hoặc sửa thông tin nghiệp vụ của chính đơn. |
| Tiền điều kiện | O1 thuộc U1, confirmed; có snapshot đủ các trường id, user_id, total_amount, shipping_address, created_at, status; dữ liệu fixture có tổng tiền và địa chỉ xác định. |
| Test Data | `PUT /api/orders/{{O1}}/cancel`; H(U1); không body. |
| Các bước | 1. GET O1 và lưu snapshot các trường trên. 2. Gửi PUT hủy O1. 3. GET lại O1 và so sánh từng trường với snapshot. |
| Expected Result | O1 chuyển confirmed → canceled; id, user_id, total_amount, shipping_address, created_at giữ nguyên. Đây là bất biến suy ra từ phạm vi thao tác hủy trong §4.6, không phải schema response chính thức. Không đặt oracle về sản phẩm, tồn kho, hoàn tiền hoặc field không có nguồn readback. |
| Why AI missed | Case 001–002 và 006 kiểm tra chủ yếu status, owner, ID hoặc đơn đối chứng; chưa đối chiếu tổng tiền, địa chỉ và thời điểm tạo của chính đơn. |

## TC-API02-039 — User hủy shipping rồi Admin hoàn tất giao hàng

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API02-039 |
| Requirement / Technique | FR-10; State Transition; Request Chaining |
| Mục tiêu | Kiểm tra thao tác hủy không hợp lệ không làm mất khả năng thực hiện transition shipping → delivered hợp lệ của Admin. |
| Tiền điều kiện | O1 thuộc U1, shipping; U1 và Admin có JWT hợp lệ; endpoint admin status có thể dùng làm request hỗ trợ trên fixture. |
| Test Data | A: PUT `/api/orders/{{O1}}/cancel`, H(U1), không body. B: PUT `/api/admin/orders/{{O1}}/status`, H(Admin), Content-Type application/json, body `{"status":"delivered"}`. |
| Các bước | 1. GET snapshot O1, xác minh shipping. 2. Gửi A, lưu response và GET O1. 3. Nếu O1 vẫn shipping, gửi B và GET lại O1. Nếu A đã làm sai trạng thái, không coi B là phép thử độc lập từ shipping; ghi checkpoint B không thực hiện do tiền điều kiện bị phá vỡ. |
| Expected Result | A bị từ chối với lỗi phù hợp, O1 vẫn shipping; sau B, O1 thành delivered, ID và owner không đổi. Nếu A làm O1 thành canceled thì case FAIL theo FR-10, B bị chặn bởi checkpoint; không ghi thêm lỗi Admin khi B chưa thực thi. Nếu A đúng nhưng B gặp lỗi, ghi rõ lỗi ở request hỗ trợ, không quy kết ngay cho endpoint cancel. |
| Why AI missed | Case 003 dừng sau lần User hủy shipping; chưa kiểm tra khả năng tiếp tục transition hợp lệ sau thao tác không hợp lệ. |

## TC-API02-040 — Hủy lần lượt hai đơn của cùng User

| Trường | Nội dung |
|---|---|
| Test Case ID | TC-API02-040 |
| Requirement / Technique | FR-10; Request Chaining; Data Isolation |
| Mục tiêu | Kiểm tra hai thao tác hủy liên tiếp với ID khác nhau không dùng nhầm trạng thái hoặc ID của request trước. |
| Tiền điều kiện | O1 thuộc U1, pending; O2 thuộc U1, confirmed; O3 thuộc U2, pending; cả ba có ID khác nhau và snapshot riêng. |
| Test Data | A: PUT `/api/orders/{{O1}}/cancel`; B: PUT `/api/orders/{{O2}}/cancel`; cả hai dùng H(U1), không body. |
| Các bước | 1. GET snapshot O1/O2/O3 bằng quyền đọc thích hợp. 2. Gửi A, GET cả ba; kiểm tra O1 canceled và O2/O3 không đổi. 3. Gửi B, GET cả ba; kiểm tra từng đơn. Ghi từng checkpoint riêng. |
| Expected Result | Sau A: O1 canceled, O2 confirmed, O3 pending. Sau B: O1 và O2 đều canceled, O3 vẫn pending; ID/owner của cả ba không đổi. Không yêu cầu mã HTTP hoặc schema chưa được đặc tả. |
| Why AI missed | Case 006 chỉ hủy một đơn và so đơn đối chứng; case 005 lặp cùng ID. Chưa kiểm tra chuỗi hủy hai ID khác nhau của cùng User với đơn thứ ba làm đối chứng. |
