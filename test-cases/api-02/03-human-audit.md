# Human Audit — API 02: PUT /api/orders/:id/cancel

| ID | Verdict | Reason | Correction |
|---|---|---|---|
| TC-API02-001 | VALID | Kiểm tra hủy đơn pending của User với hậu điều kiện rõ. | Không cần sửa. |
| TC-API02-002 | VALID | Kiểm tra transition confirmed → canceled theo FR-10. | Không cần sửa. |
| TC-API02-003 | VALID | FR-10 nói User không tự hủy đơn shipping; có kiểm tra trạng thái sau request. | Không cần sửa. |
| TC-API02-004 | VALID | Đơn đã giao không thuộc điều kiện “chưa giao” để hủy. | Không cần sửa. |
| TC-API02-005 | VALID | Request chaining kiểm tra hủy lần đầu và hủy lặp trên final state. | Không cần sửa. |
| TC-API02-006 | VALID | Có đơn đối chứng để kiểm tra phạm vi side effect. | Không cần sửa. |
| TC-API02-007 | VALID | Kiểm tra User thứ hai hủy đơn pending của chính mình. | Không cần sửa. |
| TC-API02-008 | INCOMPLETE | Quyền hủy đơn khác chủ chưa được đặc tả. | Dùng đơn pending của U1, gọi bằng U2; giả định kiểm thử là User không được hủy đơn người khác và trạng thái đơn giữ nguyên. Ghi rõ ownership policy là assumption. |
| TC-API02-009 | INCOMPLETE | Quyền hủy đơn khác chủ chưa được đặc tả. | Dùng đơn confirmed của U1, gọi bằng U2; giả định kiểm thử là User không được hủy đơn người khác và trạng thái đơn giữ nguyên. Ghi rõ ownership policy là assumption. |
| TC-API02-010 | INCOMPLETE | Chưa rõ Admin có dùng endpoint này để hủy đơn và phạm vi owner ra sao. | Nếu fixture khả thi, dùng đơn thuộc chính Admin; DDT hai trạng thái pending/confirmed. Route policy vẫn TBD. |
| TC-API02-011 | INCOMPLETE | Chưa rõ quyền Admin hủy đơn của user khác qua endpoint này. | Dùng đơn thuộc U1 để kiểm tra Admin non-owner; giữ kết quả theo quan sát cho tới khi policy được làm rõ. |
| TC-API02-012 | INCOMPLETE | FR-10 không xác định rõ transition shipping → canceled cho Admin hoặc route áp dụng. | Quan sát Admin hủy đơn shipping; chưa kết luận bug khi policy chưa rõ. |
| TC-API02-013 | VALID | SEC-02 yêu cầu JWT hợp lệ; case kiểm tra request thiếu token và trạng thái. | Không cần sửa. |
| TC-API02-014 | VALID | Kiểm tra Authorization rỗng thuộc nhóm credential không hợp lệ. | Không cần sửa. |
| TC-API02-015 | VALID | Kiểm tra Bearer thiếu token, có checkpoint trạng thái sau request. | Không cần sửa. |
| TC-API02-016 | VALID | Kiểm tra token sai định dạng không được thực hiện thao tác bảo vệ. | Không cần sửa. |
| TC-API02-017 | INCOMPLETE | Chưa mô tả đủ cách tạo và đối chứng JWT sai chữ ký. | Dùng JWT đúng cấu trúc và payload nhưng sai chữ ký; có token hợp lệ đối chứng. |
| TC-API02-018 | INCOMPLETE | Chưa có đối chứng để phân biệt lỗi token hết hạn với lỗi token khác. | Dùng JWT được ký hợp lệ nhưng có `exp` trong quá khứ; kèm token hợp lệ chưa hết hạn làm đối chứng. |
| TC-API02-019 | INCOMPLETE | DDT scheme chưa nêu đầy đủ các giá trị theo yêu cầu Human Audit. | Dùng DDT scheme `Basic` và `Token`, cả hai cùng JWT hợp lệ. |
| TC-API02-020 | INCOMPLETE | Claim policy chưa được đặc tả và cần xác minh side effect. | Dùng JWT thiếu claim `id`; kiểm tra không đơn fixture nào thay đổi. Ghi claim policy là assumption. |
| TC-API02-021 | INCOMPLETE | Cần chứng minh ID không tồn tại trước khi request và kiểm tra dữ liệu sau đó. | Xác minh ID không tồn tại trước request; sau request xác minh các đơn fixture không đổi. |
| TC-API02-022 | INCOMPLETE | Cần xác nhận các ID thử không trỏ tới đơn fixture. | Xác minh ID `0` và `-1` không tồn tại; sau từng request kiểm tra các đơn fixture không đổi. |
| TC-API02-023 | INCOMPLETE | Cần xác minh chuỗi thử không ánh xạ tới đơn hợp lệ. | Dùng `abc` và `12x`; xác minh không ánh xạ đơn hợp lệ và các đơn fixture không đổi. |
| TC-API02-024 | INCOMPLETE | Không có miền ID hoặc giới hạn số được đặc tả. | Dùng nguyên chuỗi `999999999999999999999999999999`; không ép kiểu `Number`. |
| TC-API02-025 | INCOMPLETE | Cần xác nhận encoding thực tế do client gửi và hậu điều kiện. | Xác minh URL encoding thực gửi và các đơn đối chứng không đổi. |
| TC-API02-026 | INCOMPLETE | Black-box không đủ chứng minh truy vấn dùng parameterized query. | Kiểm tra side effect; không kết luận parameterized query chỉ từ black-box. |
| TC-API02-027 | INCOMPLETE | Query dư không nằm trong contract; cách chấp nhận/từ chối chưa rõ. | Dùng O1; sau request O1 chỉ được giữ `pending` hoặc chuyển `canceled`, owner không đổi. Accept/reject chưa đặc tả. |
| TC-API02-028 | INCOMPLETE | Body và field `status` chưa được đặc tả. | Dùng O1; O1 chỉ được giữ `pending` hoặc chuyển `canceled`, owner không đổi. Accept/reject chưa đặc tả. |
| TC-API02-029 | INCOMPLETE | Schema body chưa được đặc tả. | Dùng O1; O1 chỉ được giữ `pending` hoặc chuyển `canceled`, owner không đổi. Accept/reject chưa đặc tả. |
| TC-API02-030 | INCOMPLETE | Parser/error contract cho malformed JSON chưa được nêu. | Ghi rõ giả định malformed JSON bị từ chối và O1 không đổi; đánh dấu đây là assumption. |
| TC-API02-031 | INCOMPLETE | Body không thuộc contract; cần dùng ID thực và xác minh owner/đơn control. | Chỉ gửi `id` thực của O2 trong body; O2 và owner của O1 phải không đổi. |
| TC-API02-032 | INCOMPLETE | Content-Type khi có body chưa được đặc tả; phải xác minh header thực gửi. | Kiểm tra Content-Type thực gửi. O1 chỉ được giữ `pending` hoặc chuyển `canceled`; owner không đổi. |
| TC-API02-033 | INCOMPLETE | Body không được đặc tả; cần dùng user ID có thật và xác minh ownership. | Chỉ gửi `user_id` thực của U2; owner của O1/O2 không đổi. |
| TC-API02-034 | INCOMPLETE | Chưa có requirement về che giấu sự tồn tại của đơn khác chủ. | So sánh response đã làm sạch; không kết luận information disclosure khi chưa có requirement. |
| TC-API02-035 | VALID | Kiểm tra transition confirmed → canceled với User thứ hai và đơn đối chứng. | Không cần sửa. |

## Tổng kết Human Audit

| Verdict | Số lượng |
|---|---:|
| VALID | 12 |
| INVALID | 0 |
| INCOMPLETE | 23 |
| **Tổng** | **35** |

Các correction về quyền sở hữu, route/role Admin, claim policy, request shape và response được ghi là assumption/TBD khi chưa có requirement chính thức. Bảng này ghi nhận kết quả Human Audit do sinh viên cung cấp; không phải kết luận kiểm thử hay Execute.
