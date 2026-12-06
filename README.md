# HW06 – API Testing

## 1. Thông tin sinh viên

- **MSSV:** 23120274
- **Bài tập:** HW06 – API Testing
- **Hình thức:** Cá nhân
- **SUT:** EShop
- **Repository bài tập:** [https://github.com/vinhuytran0810-cell/HW06-API-Testing](https://github.com/vinhuytran0810-cell/HW06-API-Testing)

## 2. Mục tiêu

Áp dụng AI để hỗ trợ phân tích đặc tả API, thiết kế test case, đánh giá và bổ sung các trường hợp kiểm thử. Thực hiện kiểm thử bằng Postman và Newman, báo cáo lỗi phát hiện được và tích hợp bộ kiểm thử vào GitHub Actions.

## 3. Các API được lựa chọn

| API   | Pool | Functional Requirement              | Endpoint                     |
| ----- | ---- | ----------------------------------- | ---------------------------- |
| API01 | A    | FR-04 – Personal Profile Management | `PUT /api/users/me`          |
| API02 | B    | FR-10 – Order State Machine         | `PUT /api/orders/:id/cancel` |
| API03 | C    | FR-15 – Product Management          | `POST /api/products`         |

## 4. Test Summary

### 4.1. Tổng hợp test case sau Human Review

| API      | AI-generated | Student-added |   Total |   PASS |   FAIL | BLOCKED |
| -------- | -----------: | ------------: | ------: | -----: | -----: | ------: |
| API01    |           50 |             5 |      55 |     30 |      8 |      17 |
| API02    |           35 |             5 |      40 |     24 |      3 |      13 |
| API03    |           35 |             5 |      40 |     11 |     20 |       9 |
| **Tổng** |      **120** |        **15** | **135** | **65** | **31** |  **39** |

- Số API được kiểm thử: 3.
- Số test case AI sinh: 120.
- Số test case bổ sung: 15.
- Số Test Case ID đã thực thi: 135.
- Tổng số lượt thực thi: 185.
- Số test case PASS: 65.
- Số test case FAIL: 31.
- Số test case BLOCKED: 39.

Một số test case có nhiều bộ dữ liệu kiểm thử nên tổng số lượt thực thi lớn hơn số Test Case ID.

BLOCKED là các trường hợp chưa đủ căn cứ hoặc bằng chứng để kết luận PASS hay FAIL.

### 4.2. Tổng hợp bug

| API      |  High | Medium |   Low |  Tổng |
| -------- | ----: | -----: | ----: | ----: |
| API01    |     1 |      1 |     1 |     3 |
| API02    |     0 |      1 |     0 |     1 |
| API03    |     1 |      3 |     0 |     4 |
| **Tổng** | **2** |  **5** | **1** | **8** |

Các bug phát hiện được liên quan đến phân quyền, xác thực, kiểm tra dữ liệu đầu vào và chuyển trạng thái đơn hàng.

Bug trùng nguyên nhân giữa các API được ghi nhận dưới dạng bằng chứng bổ sung thay vì tạo bug mới.

**GitHub Issues:** [https://github.com/vinhuytran0810-cell/HW06-API-Testing/issues](https://github.com/vinhuytran0810-cell/HW06-API-Testing/issues)

## 5. Các tính năng Postman đã sử dụng

- Workspaces.
- Collections và Folders.
- Environment Variables.
- Collection Variables.
- Pre-request Scripts.
- Post-response Scripts và Assertions.
- Collection Runner.
- Data-Driven Testing với dữ liệu JSON.
- Request Chaining.
- Postman Console.
- Newman CLI và HTML Reporter.

## 6. CI/CD

Bộ kiểm thử được tích hợp vào GitHub Actions, sử dụng Windows runner và Node.js.

Pipeline tự động chuẩn bị SUT, chạy tuần tự ba API, tổng hợp kết quả, kiểm tra Quality Gate và upload Newman reports.

| Chỉ số        | Kết quả |
| ------------- | ------: |
| Test Case IDs | 135/135 |
| Executions    | 185/185 |
| PASS          |      65 |
| FAIL          |      30 |
| BLOCKED       |      40 |
| Quality Gate  |    FAIL |

Pipeline đã thực thi đầy đủ bộ kiểm thử nhưng chưa đạt Quality Gate do các lỗi thực tế và các trường hợp BLOCKED.

Số liệu CI raw khác với Excel sau Human Review do test case TC-API01-045 được đánh giá lại từ BLOCKED thành FAIL.

**Hạn chế:** Chưa hoàn thành hai sample commit all-passing và one-failing theo yêu cầu của đề bài.

## 7. Agent Skill

Em triển khai Agent Skill `api-test-generator` để hỗ trợ sinh test case từ đặc tả API theo bảy bước:

1. API Contract Analysis.
2. Domain Partitioning & Boundary Value Analysis.
3. State Transition Analysis.
4. Security Analysis.
5. Schema Analysis.
6. Test Case Generation.
7. Quality Check & Handover.

Agent Skill có cơ chế Human Review sau mỗi bước, không tự suy diễn các yêu cầu chưa rõ và không tự thực thi kiểm thử.

## 8. Self-assessment

| No. | Criteria                                                           |   Grade | Self-Assessed Grade |
| --- | ------------------------------------------------------------------ | ------: | ------------------: |
| 1   | API 1 – full pipeline (generate + audit + extend + execute + bugs) |      30 |                  28 |
| 2   | API 2 – full pipeline (same criteria)                              |      30 |                  27 |
| 3   | API 3 – full pipeline (same criteria)                              |      30 |                  27 |
| 4   | Agent Skills (AI-driven test generator)                            |      10 |                   8 |
|     | **Total**                                                          | **100** |              **90** |
