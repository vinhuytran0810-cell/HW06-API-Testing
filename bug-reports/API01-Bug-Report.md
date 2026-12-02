# API 01 — Bug Report

Nguồn đối chiếu: sheet `API01` trong `test-cases/HW06-Test-Cases.xlsx`; `specs/api_specification.md`; yêu cầu FR/SEC và implementation trong `eshop-sut/README.md` và `eshop-sut/backend/server.js`; Newman reports trong `reports/api01-20261202T044110292Z/`. Giá trị cụ thể chỉ nêu khi được ghi trong Excel hoặc bằng chứng thực thi.

## BUG-API01-001 — Unauthorized role modification

- **Severity:** High
- **GitHub Issue:** [#1 — BUG-API01-001](https://github.com/vinhuytran0810-cell/HW06-API-Testing/issues/1)
- **Related Requirement:** SEC-06 — API cập nhật hồ sơ không cho phép client thay đổi `role` (`eshop-sut/README.md`).
- **Test Case IDs:** TC-009, TC-045.
- **Preconditions:** U1 đã xác thực và có role `user`; có snapshot role trước request và nguồn GET đáng tin cậy để đọc role sau request.
- **Steps to Reproduce:**
  1. Ghi nhận role hiện tại của U1.
  2. Với TC-009, gửi `PUT /api/users/me` bằng U1, body hồ sơ hợp lệ và `role: "admin"`.
  3. Với TC-045, reset fixture giữa các lượt và gửi từng variant role: `user`, `null`, `123`, `[]`, `{}`.
  4. GET lại hồ sơ U1 và so sánh role với giá trị trước request.
- **Expected Result:** Role thực tế của U1 không đổi theo SEC-06. Không yêu cầu từ chối toàn request hoặc rollback các field hồ sơ hợp lệ.
- **Actual Result:** TC-009 thất bại: assertion ghi nhận role là `admin`, khác `user`. TC-045: assertion role thất bại với các variant `role-array`, `role-number`, `role-object`; thông báo Newman lần lượt ghi giá trị so sánh là `'[object Object]'`, `'123'`, `'[object Object]'` thay vì `'user'`. `role-null` và `role-user-control` PASS. Excel sau review đã chuyển ba variant thất bại từ BLOCKED sang FAIL do vi phạm SEC-06; summary Newman gốc vẫn giữ trạng thái BLOCKED cho các variant này do `assumption-difference-requires-review`.
- **Evidence:**
  - [TC-009 — single](../reports/api01-20261202T044110292Z/TC-API01-009-single.html)
  - [TC-045 — role-array](../reports/api01-20261202T044110292Z/TC-API01-045-role-array.html)
  - [TC-045 — role-number](../reports/api01-20261202T044110292Z/TC-API01-045-role-number.html)
  - [TC-045 — role-object](../reports/api01-20261202T044110292Z/TC-API01-045-role-object.html)

## BUG-API01-002 — Missing phone number validation

- **Severity:** Medium
- **GitHub Issue:** [#2 — BUG-API01-002](https://github.com/vinhuytran0810-cell/HW06-API-Testing/issues/2)
- **Related Requirement:** FR-04 (`eshop-sut/README.md`): phone hợp lệ bắt đầu bằng `0`, dài 10–11 chữ số. `specs/api_specification.md` §2.2 nêu field body mẫu, không đặc tả quy tắc định dạng phone.
- **Test Case IDs:** TC-011, TC-012, TC-013, TC-014, TC-054.
- **Preconditions:** U1 có phone cũ hợp lệ đã xác nhận; fixture/snapshot được khôi phục trước từng case. TC-054 còn dùng U2 làm đối chứng với snapshot riêng.
- **Steps to Reproduce:**
  1. Gửi riêng từng body theo Excel với phone: 9 chữ số `091234567` (TC-011), 12 chữ số `091234567890` (TC-012), 10 chữ số không bắt đầu bằng 0 `1912345678` (TC-013), hoặc chứa chữ cái `09123A5678` (TC-014).
  2. GET hồ sơ U1 và kiểm tra phone theo FR-04.
  3. Với TC-054, lần lượt gửi A (B0 hợp lệ), B (phone `091234567`), C (phone `09123456789`); GET U1 sau mỗi lượt.
- **Expected Result:** Phone sai định dạng không được lưu thành giá trị trái FR-04. TC-054 yêu cầu bước B không lưu phone 9 chữ số; bước C phải lưu phone hợp lệ 11 chữ số. Không áp đặt mã HTTP, reject/normalize hoặc rollback field khác.
- **Actual Result:** TC-011–014 đều FAIL tại assertion kiểm tra phone sau request; Newman ghi `expected false to equal true`. Assertion áp dụng regex `^0[0-9]{9,10}$` lên phone GET được, nhưng báo cáo không ghi giá trị phone cụ thể của các lượt này. TC-054: checkpoint A PASS; tại B, GET trả `091234567` trong khi assertion mong phone cũ `0912345678`; checkpoint C PASS với phone 11 chữ số. Source `eshop-sut/backend/server.js` gán phone vào câu UPDATE mà không có kiểm tra định dạng.
- **Evidence:**
  - [TC-011 — single](../reports/api01-20261202T044110292Z/TC-API01-011-single.html)
  - [TC-012 — single](../reports/api01-20261202T044110292Z/TC-API01-012-single.html)
  - [TC-013 — single](../reports/api01-20261202T044110292Z/TC-API01-013-single.html)
  - [TC-014 — single](../reports/api01-20261202T044110292Z/TC-API01-014-single.html)
  - [TC-054 — single](../reports/api01-20261202T044110292Z/TC-API01-054-single.html)

## BUG-API01-003 — Incorrect Authorization scheme validation

- **Severity:** Low
- **GitHub Issue:** [#3 — BUG-API01-003](https://github.com/vinhuytran0810-cell/HW06-API-Testing/issues/3)
- **Related Requirement:** `specs/api_specification.md` §2 yêu cầu `Authorization: Bearer <token>`; SEC-02 trong `eshop-sut/README.md` yêu cầu JWT hợp lệ cho API bảo mật.
- **Test Case IDs:** TC-051.
- **Preconditions:** U1 có JWT hợp lệ; GET hồ sơ bằng Bearer thành công; snapshot U1 đã được ghi nhận.
- **Steps to Reproduce:**
  1. Gửi `PUT /api/users/me` với body B0 nhưng dùng header `Authorization: Basic <token U1 từ fixture>` thay cho Bearer.
  2. GET U1 bằng Bearer hợp lệ và so sánh hồ sơ với snapshot.
- **Expected Result:** Request dùng sai scheme Basic bị chặn; hồ sơ U1 không đổi. Không yêu cầu một mã HTTP cụ thể.
- **Actual Result:** Newman ghi FAIL cho cả assertion “authentication request is blocked” và “profile không đổi”. Predicate kiểm tra response ngoài dải 2xx trả false, nên request không được quan sát là bị chặn; summary không ghi mã HTTP cụ thể. Assertion snapshot cũng thất bại nhưng report không chỉ ra field nào khác. Source `authenticateToken` trong `eshop-sut/backend/server.js` lấy phần thứ hai sau dấu cách làm token và xác minh JWT, không kiểm tra scheme đầu tiên là `Bearer`.
- **Evidence:** [TC-051 — single](../reports/api01-20261202T044110292Z/TC-API01-051-single.html)



