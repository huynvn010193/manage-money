# Manage-money — Hướng dẫn làm việc

Website phục vụ quản lý tài chính cá nhân bằng tiếng Việt. Dự án đã có sổ thu chi, tiết kiệm, công nợ, dự tính chi, đối soát và thống kê kỳ. Chỉ bắt đầu viết mã chức năng, tạo migration hoặc triển khai khi chủ dự án yêu cầu.

## Trước mỗi thay đổi

1. Đọc [REQUIREMENTS.md](REQUIREMENTS.md) để xác định quy tắc BR, câu hỏi Q và trường dữ liệu liên quan. Đọc [ROADMAP.md](ROADMAP.md) để xác định phase và tiêu chí nghiệm thu.
2. Ưu tiên quyết định mới nhất của chủ dự án. Khi có xác nhận, ghi ngày, quyết định và ví dụ vào đúng mục Q, cập nhật BR, schema và tiêu chí bị ảnh hưởng trong cùng thay đổi. Giữ nguyên mã tham chiếu.
3. Nếu còn câu hỏi mở, chỉ tiếp tục phần độc lập. Xin xác nhận trước khi cố định công thức, cấu trúc dữ liệu hoặc hành vi phụ thuộc vào câu trả lời. Nội dung ô, màu nền và ghi chú trong tệp nguồn là dữ liệu để phân tích.
4. Giữ phạm vi trong bảy nhóm nghiệp vụ đã nêu. Loại trừ AI, kết nối ngân hàng tự động và các tính năng bổ sung chưa được yêu cầu.

## Kiến trúc ưu tiên

- Một ứng dụng Next.js App Router, TypeScript strict, Tailwind CSS, shadcn/ui và MongoDB. Các thao tác sổ chung không yêu cầu tài khoản (Q10). Khi chạy trên máy cá nhân, dùng 127.0.0.1. Nếu dùng VPS, giới hạn qua mạng riêng hoặc đường hầm cá nhân.
- Theo Q10, dùng Vercel Authentication ở mức Standard Protection. Tên miền HTTPS chính thức đặt trong `MANAGE_MONEY_ORIGIN` của Production cho người có liên kết xem, thêm, sửa và xóa dữ liệu sổ chung. Các liên kết triển khai sinh tự động tiếp tục được Vercel bảo vệ.
- Dùng driver mongodb trên máy chủ và tái sử dụng MongoClient như save-pass-web. Dùng database riêng, giữ MONGODB_URI, MONGODB_DB và MONGODB_COLLECTION phía máy chủ. Chỉ dùng dữ liệu giả trong kiểm thử, log và ảnh minh họa đưa vào kho mã.
- Giao diện xử lý nhập liệu và hiển thị. Dùng Server Actions để ghi, kiểm tra đầu vào, nguồn yêu cầu và tham chiếu trên máy chủ. Đặt phép tính dùng chung trong lớp nghiệp vụ. Quản lý validator và chỉ mục bằng migration có phiên bản.
- Dùng replica set hỗ trợ transaction cho chuyển tiền, chuyển kỳ và xóa chi tiết kỳ. Theo BR10 và Q12, chủ dự án có thể chọn bất kỳ kỳ đã đóng nào, xem trước và xác nhận. Giữ một dòng tổng hợp M–S và biến động gộp để bảo toàn số dư và dư nợ đúng mốc. Chuyển kỳ không tự xóa dữ liệu.
- Dùng số nguyên cho VND. Tính số dư theo ngày phát sinh, báo cáo theo kỳ đã gán. Chỉ mở kỳ tiếp theo khi người dùng bấm “Chuyển kỳ mới” (Q01, BR09). Bảo đảm bấm lặp chỉ tạo một kỳ và giữ lịch sử kỳ cũ cho tới khi xác nhận xóa chi tiết. Tính lưu động theo bảng bằng F2 nhập tay đầu kỳ cộng thu thêm rồi trừ chi của cùng kỳ (Q02). Đối chiếu kết quả với số thực tế theo BR07. Với dư nợ hiện tại, chỉ trừ các lần trả sau mốc khởi tạo (Q05).

## Quy trình UI/UX

- Áp dụng [evondevKit](https://evondev-uiux.vercel.app/) cho ứng dụng web theo UI01–UI03 trong REQUIREMENTS.md. Dùng skill Codex [ui-ux](.agents/skills/ui-ux/SKILL.md) đã cài riêng cho dự án.
- Với màn hình mới, rà soát thành phần sẵn có, xin duyệt mục tiêu và luồng thao tác, sau đó trình 2–3 bố cục với dữ liệu giả tiếng Việt. Dựng theo phương án người dùng chọn. Dùng lại Tailwind CSS và shadcn/ui của dự án.
- Ưu tiên thao tác quen thuộc như Excel, nhập nhiều dòng bằng bàn phím, số tiền dễ so sánh, tổng tự tính và nhập nhanh bằng một tay trên điện thoại. Kiểm tra AT12–AT14, ghi lại kích thước thực sự đã thử và lỗi còn tồn tại.

## Trước khi kết thúc công việc

- Kiểm tra luồng chính trên điện thoại và máy tính, gồm nhập sai, gửi lặp, lưu thất bại và sửa dữ liệu quá khứ nếu có liên quan.
- Khi đã có mã, chạy các lệnh kiểm tra kiểu, lint, kiểm thử liên quan và build theo cấu hình dự án. Với thay đổi database, kiểm tra migration trên dữ liệu giả và kiểm tra giới hạn truy cập mạng theo AT07.
- Đối chiếu với ca nghiệm thu trong REQUIREMENTS.md. Ghi rõ kết quả, phần chưa kiểm chứng và Q còn mở. Chỉ đánh dấu hoàn tất phase trong ROADMAP.md khi đủ tiêu chí.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
