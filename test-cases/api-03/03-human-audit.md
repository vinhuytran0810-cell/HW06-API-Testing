# Human Audit — API 03: POST /api/products

Kết quả Human Audit do sinh viên cung cấp và duyệt: **23 VALID, 0 INVALID, 12 INCOMPLETE, tổng 35 case**. Bản AI-generated gốc được giữ nguyên.

| Test Case ID | Verdict | Reason | Correction |
|---|---|---|---|
| TC-API03-001 | VALID | Case dương kiểm tra Admin tạo sản phẩm với dữ liệu mẫu hợp lệ và hậu điều kiện. | Không cần sửa. |
| TC-API03-002 | VALID | Kiểm tra name một ký tự trong miền hợp lệ theo FR-15. | Không cần sửa. |
| TC-API03-003 | VALID | Kiểm tra biên name 254 ký tự, ngay dưới giới hạn FR-15. | Không cần sửa. |
| TC-API03-004 | VALID | Kiểm tra name đúng giới hạn 255 ký tự theo FR-15. | Không cần sửa. |
| TC-API03-005 | INCOMPLETE | Test Data dùng name dài 256 ký tự nhưng bước xác minh lại tìm marker M05 không có trong request; không thể đối chiếu đúng dữ liệu đã gửi. | Xác minh trước khi gửi name có chính xác 256 ký tự. Sau request, so sánh snapshot delta để xác định sản phẩm mới có xuất hiện hay không; không tìm marker M05 nếu request không gửi marker đó. Giữ oracle FR-15: name vượt 255 không được tạo; response status/schema vẫn TBD. |
| TC-API03-006 | VALID | Kiểm tra trường name bắt buộc theo FR-15. | Không cần sửa. |
| TC-API03-007 | VALID | Kiểm tra chuỗi rỗng không cung cấp name có giá trị; không đặt HTTP status. | Không cần sửa. |
| TC-API03-008 | INCOMPLETE | FR-15 quy định name bắt buộc nhưng chưa giải thích rõ cách xử lý JSON null. | Đối chiếu FR-15: nêu rõ name là trường bắt buộc và payload gửi giá trị null. Nếu kết luận null bị từ chối chưa đủ căn cứ trong đặc tả, ghi đó là assumption; giữ TBD cho policy riêng của null, không đặt status/schema. |
| TC-API03-009 | INCOMPLETE | Đặc tả không quy định trim hoặc xử lý name chỉ gồm khoảng trắng. | Giữ kết quả accept/reject và normalization là TBD; ghi nhận sản phẩm và giá trị quan sát được, không kết luận case PASS/FAIL theo giả định trim. |
| TC-API03-010 | VALID | Kiểm tra name Unicode/Vietnamese trong giới hạn; giới hạn đếm Unicode được nêu là khoảng trống riêng. | Không cần sửa. |
| TC-API03-011 | INCOMPLETE | Hậu điều kiện tạo sản phẩm và checkpoint SEC-04 ở UI là hai mục tiêu khác nhau; API response không chứng minh dữ liệu hiển thị an toàn. | Giữ kiểm tra API cho hậu điều kiện tạo sản phẩm. Tách checkpoint UI render SEC-04; không kết luận XSS chỉ từ API response. Nếu không có bằng chứng UI, ghi checkpoint đó TBD/BLOCKED. |
| TC-API03-012 | INCOMPLETE | Kiểm tra black-box side effect không chứng minh truy vấn được triển khai bằng parameterized query. | Giữ kiểm tra black-box để xác minh chuỗi được xử lý như dữ liệu và sản phẩm nền không đổi. Ghi riêng rằng bằng chứng parameterized query cần source/query evidence; không suy ra chỉ từ API response. |
| TC-API03-013 | INCOMPLETE | FR-15 và request example chưa xác định requiredness, type hoặc nullability của description. | Giữ các variant DDT và kết quả quan sát; acceptance/rejection, type, requiredness và nullability của description để TBD. |
| TC-API03-014 | INCOMPLETE | FR-15 và request example chưa xác định requiredness, type hoặc URL format của imageUrl. | Giữ các variant DDT và kết quả quan sát; không tự yêu cầu URL hợp lệ hay ép type. Requiredness, type, nullability và format để TBD. |
| TC-API03-015 | VALID | Kiểm tra đại diện số dương theo điều kiện price > 0 của FR-15; không áp đặt precision. | Không cần sửa. |
| TC-API03-016 | VALID | Kiểm tra giá nguyên dương hợp lệ theo FR-15. | Không cần sửa. |
| TC-API03-017 | VALID | Giá 0 không thỏa điều kiện price > 0 của FR-15. | Không cần sửa. |
| TC-API03-018 | VALID | Giá âm không thỏa điều kiện price > 0 của FR-15. | Không cần sửa. |
| TC-API03-019 | VALID | Kiểm tra price bắt buộc theo FR-15. | Không cần sửa. |
| TC-API03-020 | VALID | Null không phải số dương theo điều kiện FR-15; error representation vẫn TBD. | Không cần sửa. |
| TC-API03-021 | INCOMPLETE | Chưa làm rõ JSON numeric type và khả năng server coercion đối với chuỗi số. | Ghi chính xác payload gửi price dưới dạng JSON string. Phân biệt yêu cầu price là số với giả định về coercion của implementation; nếu đặc tả không xác định cách xử lý chuỗi số, giữ kết quả riêng đó là TBD, không áp đặt status. |
| TC-API03-022 | VALID | DDT kiểm tra các kiểu JSON boolean, array và object không phải numeric value theo FR-15. | Không cần sửa. |
| TC-API03-023 | VALID | Kiểm tra chọn category thứ hai đã xác minh có trong danh sách theo FR-15. | Không cần sửa. |
| TC-API03-024 | VALID | Kiểm tra category bắt buộc phải được chọn từ danh sách theo FR-15. | Không cần sửa. |
| TC-API03-025 | VALID | Null không chọn một category có sẵn theo FR-15; response contract vẫn TBD. | Không cần sửa. |
| TC-API03-026 | VALID | Kiểm tra tham chiếu category đã xác minh không tồn tại trong danh sách. | Không cần sửa. |
| TC-API03-027 | VALID | Chuỗi rỗng không xác định category để chọn từ danh sách; không đặt status/error schema. | Không cần sửa. |
| TC-API03-028 | INCOMPLETE | Đặc tả yêu cầu chọn category có sẵn nhưng không xác định representation ID dạng chuỗi hay quy tắc coercion. | Giữ nguyên variant chuỗi ID và ghi nhận kết quả quan sát; acceptance/coercion của string category ID là TBD, không kết luận hợp lệ hoặc không hợp lệ. |
| TC-API03-029 | INCOMPLETE | Oracle hiện gộp boolean/array/object vào một nhận định type restriction chưa được quy định rõ. | Với từng variant, xác minh category thực tế được tham chiếu có tồn tại trong danh sách hay không. Chỉ đánh giá theo yêu cầu chọn category có sẵn; không tự đặt type restriction. Nếu không thể diễn giải giá trị thành category để kiểm tra membership, ghi rõ giới hạn và giữ kết luận variant đó TBD. |
| TC-API03-030 | VALID | FR-12/SEC-02 yêu cầu JWT hợp lệ cho thao tác ghi; case kiểm tra thiếu Authorization và side effect. | Không cần sửa. |
| TC-API03-031 | INCOMPLETE | API Specification §2 quy định Authorization Bearer; phân loại Basic/Token là scheme sai, không phải khoảng trống scheme của endpoint. | Đối chiếu §2 và hiệu chỉnh oracle: malformed/expired JWT không được tạo sản phẩm; các variant Basic và Token không đáp ứng scheme Bearer nên không được xem là request xác thực hợp lệ và không được tạo sản phẩm. Không đặt HTTP status/schema. |
| TC-API03-032 | VALID | Kiểm tra role claim thiếu hoặc không đúng admin theo FR-12/SEC-03; đây không phải case Authorization scheme. | Không cần sửa. |
| TC-API03-033 | VALID | JWT User hợp lệ không thỏa yêu cầu role admin trong token theo FR-12/SEC-03. | Không cần sửa. |
| TC-API03-034 | VALID | Kiểm tra field role trong body không thay thế role admin bắt buộc trong token. | Không cần sửa. |
| TC-API03-035 | INCOMPLETE | Case là positive authorization control nhưng mục tiêu hiện tại gần trùng TC-API03-001; cần làm rõ giá trị riêng trong nhóm authorization. | Nêu mục tiêu là control xác nhận đường đi authorization cho Admin JWT hợp lệ, làm đối chứng với TC-API03-030–034. Giữ dữ liệu hợp lệ và hậu điều kiện tạo sản phẩm; không tính đây là mục tiêu kiểm tra dữ liệu mới, không đổi oracle. |

## Tổng kết Human Audit

| Verdict | Số lượng |
|---|---:|
| VALID | 23 |
| INVALID | 0 |
| INCOMPLETE | 12 |
| **Tổng** | **35** |

