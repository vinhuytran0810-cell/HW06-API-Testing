# Báo cáo CI/CD – HW06 API Testing

## 1. Mục tiêu

Tự động chạy ba bộ API test theo cùng một quy trình, lưu kết quả thực tế và chặn pipeline khi có FAIL, BLOCKED hoặc thiếu bằng chứng.

## 2. Cấu hình pipeline

Pipeline dùng GitHub Actions trên `windows-latest`, Node.js 24.11.1, Postman Collection và Newman 6.2.3 với `newman-reporter-htmlextra` 1.23.1. SUT EShop được checkout tại commit `85af3ba875c88283615e22cb108f13e2fccaf0e9`.

## 3. Quy trình

Workflow checkout HW06 và SUT đã pin, tạo bản disposable từ backend, cài dependencies bằng `npm ci`, rồi chạy API01, API02 và API03 tuần tự. `summarize-ci.mjs` thu nhận report mới của từng suite, kiểm tra ID/execution, phân loại kết quả và ghi GitHub Actions Job Summary. Workflow upload HTML, `summary.json` và `index.html` thành artifact kể cả khi Quality Gate thất bại.

## 4. Kết quả Full Suite CI

| API | Test Cases | PASS | FAIL | BLOCKED | Executions |
|---|---:|---:|---:|---:|---:|
| API01 | 55 | 30 | 7 | 18 | 83/83 |
| API02 | 40 | 24 | 3 | 13 | 48/48 |
| API03 | 40 | 11 | 20 | 9 | 54/54 |
| **Tổng** | **135** | **65** | **30** | **40** | **185/185** |

Theo execution: **79 PASS, 37 FAIL, 69 BLOCKED**. Runner/transport/system issues: **0**; incomplete executions: **0**; checkpoint/report evidence issues: **6**; policy/assumption BLOCKED executions: **64**. **Quality Gate: FAIL.**

## 5. Diễn giải Quality Gate

Toàn bộ 135 Test Case ID và 185 execution đã hoàn tất. Pipeline FAIL do có test FAIL/BLOCKED và các checkpoint/policy chưa được giải quyết; không phải do lỗi khởi tạo CI hay lỗi Runner/transport/system.

## 6. Đối chiếu Excel sau Human Review

CI giữ phân loại raw tự động: **65 PASS, 30 FAIL, 40 BLOCKED**. Excel sau Human Review ghi **65 PASS, 31 FAIL, 39 BLOCKED**. Chênh lệch một case là `TC-API01-045`: Human Review điều chỉnh case này từ BLOCKED thành FAIL do đánh giá vi phạm SEC-06. Vì vậy số FAIL tăng một và BLOCKED giảm một trong Excel; report CI raw không bị sửa theo kết quả review.

## 7. GitHub Actions run và screenshot

Screenshot thực tế nằm tại:

![Job Summary và Quality Gate](../evidence/ci-cd/ci-full-suite-summary.png)
![Log thực thi đủ 185 lượt](../evidence/ci-cd/ci-full-suite-execution.png)
![Artifact Newman được upload](../evidence/ci-cd/ci-full-suite-artifacts.png)

**GitHub Actions run:** [Full Suite CI](https://github.com/vinhuytran0810-cell/HW06-API-Testing/actions/runs/47647403236)

## 8. Hạn chế và sample commits

Hai sample commit all-passing và one-failing theo đề bài **chưa hoàn thành**. Chưa triển khai Mock SUT; không sửa SUT, oracle hoặc kết quả để làm pipeline xanh. Kết quả report ở đây là raw CI và được giữ tách biệt với Excel đã qua Human Review.

## 9. Kết luận

CI chạy đủ ba API, hoàn thành 185/185 execution, tổng hợp và lưu artifacts đúng quy trình. Quality Gate phản ánh trung thực các FAIL, BLOCKED và checkpoint chưa được giải quyết.
