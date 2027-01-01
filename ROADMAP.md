# Manage-money — Lộ trình 6 phase

Ứng dụng đã có sổ thu chi theo bố cục A, tiết kiệm, công nợ, dự tính chi, đối soát và thống kê theo kỳ. Các mã BR, Q và AT tra tại [REQUIREMENTS.md](REQUIREMENTS.md). Quy ước làm việc nằm trong [AGENTS.md](AGENTS.md).

## Phase 1 — Chốt kỳ báo cáo và dựng nền tảng

**28/12/2026 · Đã chọn [phương án A](docs/phase-1/wireframe.html).** Dùng bảng rộng với dòng tổng chi nổi bật trước mỗi ngày trên máy tính và điện thoại (UI04). Đã cài evondevKit v0.9.3 riêng cho dự án. Phase 1 đang triển khai phần nền tảng.

- **Tiến độ 28/12/2026.** Đã khởi tạo ứng dụng, kiểm tra đọc, ghi và hoàn tác trên `manage-money.manage-money`, dựng sổ theo kỳ và thao tác mở, chuyển kỳ. Kiểm thử tạo và chuyển kỳ trên MongoDB tạm. Dữ liệu lịch sử Q08 và quy tắc điền sẵn Q09 còn chờ xác nhận.
- **Q01 đã chốt.** Người dùng bấm “Chuyển kỳ mới” để kết thúc kỳ đang dùng. Theo Q08, cần xác định mốc theo dõi, phạm vi lịch sử và cách xử lý ngày trống. Đã kiểm tra 13 công thức trên bản xuất gốc.
- **Thiết kế theo evondevKit (UI01–UI03).** Duyệt mục tiêu nhập thu chi và đối soát, sau đó trình 2–3 bố cục có nội dung tiếng Việt trên máy tính và điện thoại. Chốt phương án trước khi dựng giao diện. Thống nhất kiểu ô nhập, số tiền, dòng tổng và trạng thái lưu.
- **Thực hiện BR01, BR09.** Khởi tạo Next.js, TypeScript, Tailwind CSS, shadcn/ui và MongoDB dùng driver Node.js với replica set. Theo Q10, mở thẳng sổ cá nhân trên localhost. Thiết lập migration, validator, chỉ mục, định dạng VND và điều hướng responsive. Tạo periods và nút chuyển kỳ, xử lý bấm lặp và lỗi khi mở kỳ.
- **Nghiệm thu.** Kiểm tra phân kỳ tại cuối tháng, tháng 2 và giao năm theo AT06. Kiểm tra giới hạn truy cập riêng theo AT07 và thử hoàn tác transaction. Giao diện chọn kỳ sử dụng được ở 360 px và desktop.

## Phase 2 — Tài khoản và nhập thu chi hằng ngày

- **Tiến độ 28/12/2026.** Đã triển khai nhập tại ô theo mẫu A, quản lý tài khoản, nhập/sửa/hủy thu chi và chuyển tiền, lọc theo loại/tài khoản/nội dung, số dư và tổng chi theo ngày/cả kỳ. Kiểm tra Enter ở cột Số tiền và Nội dung, sửa dòng đã lưu, chuyển qua dòng tổng ngày, giữ ngày/tài khoản và thử lại sau khi mất phản hồi. Kiểm tra trên trình duyệt Chrome ở 360, 375, 768, 1024, 1280 và 1440 px với MongoDB tạm. Chạy lại bằng `npm run build` rồi `npm run test:keyboard`.
- **Bổ sung 29/12/2026 · Q13.** Có nút “Xóa tài khoản” cho ví đã ngừng và hết số dư. Sau xác nhận, ứng dụng kiểm tra lại tham chiếu rồi xóa tài khoản và các dòng đã hủy trong cùng transaction. Đã thử AT19 với MongoDB tạm và Chrome ở 360, 375, 768, 1024, 1280 và 1440 px, gồm hủy, xác nhận dựa trên dữ liệu cũ, lỗi phản hồi, gửi lại và hoàn tác khi xóa thất bại.
- **Định dạng ngày · Q14.** Sổ, biểu mẫu và báo cáo dùng dd/mm/yyyy. Dùng lịch trình duyệt hoặc nhập trực tiếp. Đã thử AT20 trên Chrome en-US ở 360, 375, 768, 1024, 1280 và 1440 px, kiểm tra ngày đã lưu dạng ISO, từ chối ngày sai và chuyển ô bằng Enter.
- **Chọn ngày linh động · Q15.** Cho nhập bù và ghi trước ngày tương lai với thu, chi và chuyển giữa các tài khoản lưu động. Đã thử AT21 với MongoDB tạm và Chrome ở 360, 375, 768, 1024, 1280 và 1440 px. Kiểm tra kỳ đã gán, số dư theo mốc phát sinh và việc giữ số dư sau khi xóa chi tiết.
- **Vị trí dòng nhập · 30/12/2026.** Đặt dòng mới ở cuối nhóm hôm nay khi mở kỳ đang dùng. Đã thử thứ tự hai ngày, nhóm hôm nay trống, Enter giữ ngày và tài khoản, và lỗi lưu với MongoDB tạm. Kiểm tra Chrome ở 360, 375, 768, 1024, 1280 và 1440 px. Probe còn báo độ tương phản của chữ gợi ý tìm kiếm và phần tổng lưu động xuống dòng ở 360 và 375 px.
- **Thu gọn công cụ tài chính.** Đã kiểm tra khối mặc định đóng khi tải sổ, mở bằng Enter, và sửa công nợ trực tiếp từ bảng khi khối đang đóng. Bảng thu chi lên cao hơn khi thu gọn ở sáu độ rộng từ 360 đến 1440 px. Khi mở khối, khoảng đệm 12 px dưới tiêu đề đã được kiểm tra trên Chrome ở cả sáu độ rộng.
- **Thu gọn dải tổng hợp đầu kỳ.** Đã thử trên Chrome ở 360, 375, 768, 1024, 1280 và 1440 px với MongoDB tạm. Dải tổng hợp thấp hơn ở cả sáu độ rộng, số tiền hàng tỷ và số âm hiển thị đầy đủ, “Đã chi cả kỳ” vẫn có cỡ chữ lớn nhất.
- **Mẫu sổ mobile 31/12/2026.** Đã thử bố cục ở 360, 375, 390 và 428 px trên Chrome với dữ liệu giả. Đã kiểm tra thanh dưới, lối tắt, chọn kỳ, tìm và lọc, mở giao dịch để sửa, lỗi lưu và số tiền hàng tỷ trên một dòng. Thanh dưới giữ nút cộng ở giữa và mục Thêm theo ảnh đã chọn. Luồng nhập Excel trên máy tính đã qua kiểm thử bàn phím ở 768, 1024, 1280 và 1440 px. Probe desktop còn ghi nhận độ tương phản của chữ gợi ý tìm kiếm đã nêu ở trên.
- **Nút Lưu trên mobile (AT13).** Đã thử trên Chrome ở 360 và 375 px với MongoDB tạm. Popup đóng sau khi lưu thành công và giữ dữ liệu nếu mất kết nối. Bấm **+** lần nữa giữ ngày và tài khoản vừa dùng.
- **Bảng thêm giao dịch từ đáy trên mobile (AT13).** Đã thử mở bằng nút **+** ở 360 và 375 px trên Chrome với MongoDB tạm. Khi giả lập bàn phím thu nhỏ vùng hiển thị, phần nhập vẫn cuộn được và nút **Lưu** vẫn nằm trong vùng nhìn thấy. Đã thử lỗi lưu, thử lại thành công và mở lần nhập tiếp theo.
- **Bảng toàn màn hình và vuốt để đóng (AT13).** Kiểm tra Chrome ở 360 và 375 px. Ở 360 px, đã thử ẩn thanh cuộn, cuộn phần nhập khi giả lập bàn phím, vuốt ngắn để bảng trở lại vị trí cũ và vuốt dài để đóng. Mở lại bằng nút **+** vẫn thấy bản nháp.
- **Thử React Modal Sheet 01/01/2027 (AT13).** Nút **+** mở form thêm giao dịch bằng React Modal Sheet 5.7.1 và Motion. Đã thử trên Chrome ở 360 và 375 px, khung ngang 844 × 390 px, vùng hiển thị co lại khi giả lập bàn phím, giữ tiêu điểm trong bảng, vuốt đóng, giữ bản nháp, lưu lỗi và thử lại thành công.
- **Vị trí bảng khi mở bàn phím (AT13).** Đã thử trên Chrome ở 360 px với vùng hiển thị co lại và lệch 24 px. Khung bảng giữ nguyên, tiêu đề bám đầu vùng nhìn thấy, nút **Lưu** vẫn hiện và vùng nhập cuộn vừa đủ để thấy ô Ghi chú.
- **Đánh dấu khoản chi nổi bật (AT26, Q07).** Đã thử ngôi sao, nền đỏ nhạt và chữ đen in đậm toàn dòng trên Chrome ở 1280 px, cùng nút đánh dấu, bỏ dấu và định dạng dòng trên mobile ở 360 px. Kiểm thử MongoDB tạm xác nhận dấu còn sau tải lại và lần lưu lỗi, giữ nguyên tổng chi và số dư, gửi lặp chỉ ghi một lần và từ chối phiên bản cũ.

- **Q02 đã chốt.** Chốt Q09 về gợi ý số dư khi chuyển kỳ. Khi mở kỳ, cho nhập F2 là số lưu động đầu kỳ. Cộng các khoản thu thêm G5 và trừ chi G25 cùng kỳ để tính E5. Xác nhận Q02a về số âm và Q07 về nhóm chi, ký hiệu trong sổ.
- **Thực hiện BR02, BR03.** Tạo accounts, categories và transactions. Nhập số dư đầu, thu, chi, chuyển tiền, sửa, hủy, lọc và nhập liên tiếp. Hiển thị lịch sử và số dư từng tài khoản.
- **Nghiệm thu.** Đạt AT01, AT06–AT08, AT12, AT13 và AT15. Kiểm tra tổng chi từng ngày theo UI04. Kiểm tra sửa tại ô, nhập liên tiếp bằng bàn phím và lưu lại sau lỗi trên điện thoại. Kiểm tra F2 độc lập với tổng thực tế, chuyển cùng tài khoản, gửi lặp và lỗi giữa lúc chuyển. Hủy chuyển tiền phải khôi phục số dư hai bên. Nhập được nhiều dòng cùng ngày trên điện thoại.

## Phase 3 — Tiết kiệm và công nợ

- **Tiến độ 28/12/2026.** Đã triển khai số dư tiết kiệm, gửi/rút gốc, ghi lãi thực nhận, mở dư nợ hoặc giải ngân mới, trả/thu gốc từng phần, tất toán và xem lịch sử. Kiểm thử trên MongoDB tạm theo AT02, AT03 và AT09, gồm gửi lặp, sửa/hủy và hai kỳ cùng thanh toán. Đã thử các luồng trên Chrome ở 360, 375, 768, 1024, 1280 và 1440 px.
- **Khóa Tiết kiệm 30/12/2026.** Đã thử mã sai, mã đúng có số 0 đầu, kiểm tra dữ liệu gửi xuống khi tải lại và chặn sửa giao dịch tiết kiệm khi chưa mở khóa. Đã kiểm tra hộp nhập mã trên Chrome ở 360, 375, 768, 1024, 1280 và 1440 px với MongoDB tạm.
- **Q05 đã xác nhận khoản vay mua xe là dư phải trả hiện tại.** Chốt chiều khoản G10 và nhu cầu theo dõi lãi, kỳ hạn. Xác nhận Q04 về tiết kiệm.
- **Thực hiện BR03–BR05.** Bổ sung tài khoản tiết kiệm, giao dịch lãi, collection debts và liên kết với giao dịch gốc. Hiển thị chi tiết từng khoản, tổng tiết kiệm, tổng phải thu và phải trả riêng.
- **Nghiệm thu.** Đạt AT02, AT03, AT07, AT09. Kiểm tra dư nợ khởi tạo, tất toán, sửa lần trả trước, hủy giải ngân khi đã trả một phần và hai lần trả đồng thời vượt dư. Đối chiếu số dư sau khi gửi và rút gốc.

## Phase 4 — Dự tính chi và số còn có thể dùng

- **Đã triển khai phần theo từng kỳ.** Đã có lập, sửa, hủy dự tính, gắn/gỡ khoản chi và tổng đã chi, còn lại, vượt dự tính. Thử theo AT04 trên MongoDB tạm, gồm lưu lặp, khoản trả nhiều lần, chi vượt, chỉnh sửa và hủy. Đã kiểm tra luồng tạo, liên kết, gỡ liên kết trên Chrome ở 360, 375, 768, 1024, 1280 và 1440 px. Quy tắc chuyển tiếp và dữ liệu dự tính của bảng cũ còn chờ Q06.
- **Định dạng số tiền khi nhập.** Ô dự tính tự chèn dấu chấm hàng nghìn. Đã thử thêm ở 1440 px và sửa giữa số ở 375 px trên Chrome, gồm vị trí con trỏ và số nguyên lưu vào MongoDB tạm.
- **Bảng trong popup Dự tính chi.** Đã thử tên dài, số tiền hàng tỷ và chênh lệch âm trên Chrome ở 360, 375, 768, 1024, 1280 và 1440 px. Bảng vừa khung ở cả sáu độ rộng. Luồng thêm, sửa, liên kết, gỡ liên kết và xác nhận hủy đã qua kiểm thử với MongoDB tạm.
- **Cần chốt Q06** và đối chiếu công thức với Q02.
- **Thực hiện BR06.** Tạo planned_expenses, liên kết khoản chi thực tế với dự tính. Hiển thị tổng dự tính, đã chi, chưa chi, vượt dự tính và số có thể chi tại mốc xem.
- **Nghiệm thu.** Đạt AT04, AT07. Kiểm tra khoản trả nhiều lần, chi vượt, chi ngoài kế hoạch, sửa ngày sang kỳ khác và hủy liên kết. Tổng kế hoạch khớp từng dòng, mỗi lần thanh toán chỉ trừ số dư một lần.

## Phase 5 — Đối soát, thống kê tháng và xóa chi tiết kỳ cũ

- **Đã triển khai 29/12/2026.** Có đối soát theo ngày và tài khoản, lịch sử lần đo, đánh dấu khi sổ thay đổi, xem tổng trước khi chuyển kỳ, thống kê kỳ và mở sổ từ tổng thu hoặc tổng chi. Theo Q12, cho chọn bất kỳ kỳ đã đóng và xem trước bảy cột M–S. Khi xác nhận, ứng dụng xóa chi tiết và ghi số dư chuyển tiếp trong cùng một transaction MongoDB.
- **Báo cáo Chi theo nhóm.** Đã chọn bố cục B gồm biểu đồ vòng và bảng số tiền, tỷ trọng. Bấm từ Thống kê để mở báo cáo của kỳ đang xem trong cùng tab. Đã thử kỳ trống, khoản chi chưa phân nhóm, khoản đã hủy, kỳ chỉ còn tổng hợp và giao diện Chrome ở 360, 375, 768, 1024, 1280 và 1440 px với MongoDB tạm.
- **Màu biểu đồ Chi theo nhóm.** Đã kiểm tra màu các lát khớp với chấm trong bảng ở sáu độ rộng từ 360 đến 1440 px. Dữ liệu giả gồm kỳ có ba nhóm và kỳ có bảy nhóm để kiểm tra phần gộp màu xám.
- **Xuất Excel theo kỳ (AT22).** Đã thử tải tệp bằng Chrome ở 360 và 1440 px trên MongoDB tạm. Đã đọc lại dữ liệu của kỳ mở, kỳ đóng, kỳ rỗng và kỳ chỉ còn tổng hợp. Đã kiểm tra thử lại sau lỗi, giới hạn nguồn yêu cầu, định dạng ngày và số, cùng phạm vi dữ liệu Tiết kiệm.
- **Mẫu Excel ba cột (AT22).** Đã tải từ sổ ở 360 px và báo cáo ở 1440 px với dữ liệu giả. Đã đối chiếu tổng chi, thứ tự ngày, ô ngày để trống trên các dòng tiếp theo, khoản ghi từ tháng trước và tệp kỳ rỗng. Đã kiểm tra bản in ngang bằng LibreOffice Calc với cả ba cột trên cùng trang. Quy tắc tô đỏ các khoản theo ảnh còn chờ Q07.
- **Kiểm thử.** MongoDB tạm đã qua đối soát với số dư trống, số lệch âm, các tài khoản lệch ngược dấu và đo lại sau chỉnh sửa (AT05, AT10, AT11). Đã thử xóa kỳ ở giữa rồi xóa kỳ cũ nhất, gửi lặp, sửa sau khi xem trước và hoàn tác lỗi giữa transaction (AT16–AT18). Đã thử Chrome ở 360, 375, 768, 1024, 1280 và 1440 px, gồm lỗi lưu, hủy xem trước, tổng âm và số tiền hàng tỷ. AT07 đã kiểm tra giới hạn localhost và yêu cầu khác nguồn trên môi trường thử.
- **Cần xác nhận Q03 và Q07 trước khi chốt nghiệm thu.** Khi xác nhận xóa, các ô O–S cho nhập tay. Có thể chọn gợi ý chênh lệch từ ngày đối soát gần nhất nếu kết quả còn hợp lệ. Đã xác minh kết nối và lệnh đọc trên Atlas. Các thao tác ghi và xóa trong kiểm thử dùng MongoDB tạm với dữ liệu giả.

## Phase 6 — Nghiệm thu thay bảng tính và triển khai

- **Điều kiện đầu vào.** Chốt các Q ảnh hưởng đến dữ liệu sử dụng thực tế. Áp dụng phạm vi truy cập Vercel theo Q10. Khi dùng VPS, giới hạn qua mạng riêng.
- **Thực hiện.** Chạy thử một kỳ hoàn chỉnh theo phạm vi Q08. Nếu bắt đầu từ số dư, đối chiếu từng tài khoản, tiết kiệm và công nợ tại cùng mốc. Nếu giữ lịch sử, đối chiếu K25, C25, G25 theo từng khối tháng 10–12/2026, kiểm tra hai ngày giao kỳ 27/10 và 29/11, tránh ghi trùng số dư đầu với giao dịch cũ. Kiểm tra giao diện theo UI03 và AT14 trên cả sáu độ rộng, ghi nhận kết quả từng kích thước. Kiểm tra migration, cấu hình MongoDB và giới hạn truy cập riêng, sao lưu và khôi phục thử trước khi chuyển sang sử dụng.
- **Nghiệm thu.** Chạy lại AT01–AT22, kiểm tra kiểu, lint, build và thử mở sổ trực tiếp, ghi, đọc lại trên môi trường đích. Ghi nhận sai lệch theo từng khoản và xử lý hoặc có xác nhận của chủ dự án. Chỉ chuyển sang dùng chính thức khi số dư, công nợ và tổng kỳ khớp theo quy tắc đã chốt.
- **Kiểm tra Vercel 31/12/2026.** Đã đổi sang Standard Protection theo Q10. Kiểm tra HTTP không mang phiên đăng nhập đã mở được sổ trên tên miền Production và trang báo MongoDB đã kết nối. Liên kết triển khai sinh tự động vẫn chuyển đến Vercel Authentication. Luồng ghi cùng nguồn đã thử với dữ liệu giả.

## App iPhone — Sổ thu chi

- **Bản đầu theo UI06 và AT23.** Đã có Expo SDK 54, React Native Paper và API dùng chung với website. Sổ có chọn kỳ, tìm và lọc, thêm, sửa, hủy, nhập tiếp cùng ngày và tài khoản. Các công cụ tài chính khác có phần xem nhanh và liên kết đến web. Tiết kiệm mở khóa trên web.
- **Kiểm thử 31/12/2026.** Kiểm tra giao diện trên giả lập iPhone SE ở 375 điểm và iPhone 16 ở 393 điểm. Trên iPhone 16, thêm khoản chi 35.000 đ, kiểm tra số dư, tổng ngày, tổng kỳ và dữ liệu giữ lại khi nhập tiếp, rồi hủy khoản mẫu. Kiểm thử API trên MongoDB tạm xác minh dữ liệu đọc được từ web và app, sửa, gửi lại cùng mã và chặn phiên bản cũ. API Production trên Vercel đã trả dữ liệu thành công. Bản cài cho iPhone thật còn chờ đăng ký thiết bị và ký bằng tài khoản Apple Developer.
- **Chuẩn bị Expo Internal Distribution.** Profile `preview` dùng Vercel Production. Đã xác minh gói tải lên EAS giữ mã iOS và quy tắc dùng chung. Tạo thư mục native iOS và xuất bundle từ bản sao sạch thành công. Mac nhận iPhone thật. Nghiệm thu còn bước hoàn tất đăng nhập Expo, ký Ad Hoc cho thiết bị, cài từ link và mở Sổ thu chi từ biểu tượng trên màn hình chính.
- **Cài thử qua Xcode miễn phí.** Chủ dự án chọn dùng Personal Team để cài trên iPhone cá nhân. Dùng cấu hình Release để app mở từ màn hình chính với bundle tích hợp. Đã tạo workspace iOS và ghép đôi iPhone có Chế độ nhà phát triển. Hồ sơ ký miễn phí cần làm mới qua Xcode sau khi hết hạn.
- **Cài thành công trên iPhone thật.** Xcode 27.3 ký bản Release 1.0.0 bằng Apple Development của Personal Team. Đã kiểm tra bundle JavaScript, chữ ký, hồ sơ thiết bị và xác nhận app chạy trên iPhone 15 Pro sau bước tin cậy chứng thư. Hồ sơ của bản cài này hết hạn lúc 13:56 ngày 07/01/2027 theo giờ Việt Nam.
- **PWA làm bản sử dụng chính trên iPhone.** Theo UI07, Sổ thu chi có manifest mở độc lập và biểu tượng Manage-money cho Safari. Chủ dự án đã mở được bản PWA trên iPhone. Kiểm tra AT24 gồm biểu tượng trong Safari giả lập iPhone 16, manifest và biểu tượng trên Vercel Production, đọc sổ chung qua HTTPS và kiểm thử lưu bằng dữ liệu mẫu.
- **Thông báo bản cập nhật PWA (AT25).** Đã thử đổi mã triển khai giả lập trên Chrome ở 1280 và 360 px với MongoDB tạm. Khi có bản nháp hoặc đang lưu, nút nhắc xử lý dữ liệu trước. Sau khi lưu, nút tải lại đúng kỳ và bộ lọc. Đóng thông báo một bản vẫn nhận được thông báo bản kế tiếp. Trên Vercel Production đã kiểm tra mã triển khai khớp với trang, thông báo giả lập ở 390 px và tải lại cùng địa chỉ ở chế độ Chrome mô phỏng điện thoại.
- **Ngừng bản native theo yêu cầu chủ dự án.** Đã gỡ bản cài Xcode khỏi iPhone, chuyển mã native và cấu hình EAS vào Thùng rác trên Mac và bỏ API riêng của bản native. PWA tiếp tục dùng luồng web và sổ chung theo UI07.
