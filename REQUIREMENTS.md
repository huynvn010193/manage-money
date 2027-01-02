# Manage-money — Đặc tả nghiệp vụ và dữ liệu

Mục tiêu là thay bảng tính cá nhân bằng website hỗ trợ ghi giao dịch hằng ngày, kiểm tra số dư và xem lại từng kỳ. Phạm vi do chủ dự án yêu cầu gồm thu chi, tài khoản, tiết kiệm, công nợ, dự tính chi, đối soát và thống kê tháng.

## 1. Phân tích nguồn

Đã kiểm tra bảng tính gốc ngày 28/12/2026 qua bản xuất Excel. Tính lại độc lập từ các ô nguồn cho kết quả khớp **13/13 công thức**. Không thấy ô lỗi trong bản xuất. Các phép kiểm tra này xác nhận cách tính hiện tại. Chủ dự án quyết định các thay đổi nghiệp vụ ở mục 5.

### Công thức đã kiểm tra

Đơn vị là đồng. Địa chỉ mặc định thuộc Trang tính1.

| Ô | Công thức | Ý nghĩa |
| --- | --- | --- |
| G2 | `=H2+I2` | Tổng hai tài khoản tiết kiệm, tách khỏi lưu động. |
| G5 | `=SUM(K13:K24)` | Thu thêm kỳ tháng 12/2026 theo xác nhận của chủ dự án. Tiêu đề cũ ghi tháng 11. |
| G25 | `=SUM(G27:G300)` | Chi kỳ 12/2026, gồm 140 dòng có số tiền. |
| E5 | `=F2+G5-G25` | Lưu động nhập tay cộng thu rồi trừ chi. |
| I8 | `=SUM(F8:H8)` | Ngân hàng + Ví + Momo thực tế. |
| J8 | `=E5-I8` | Số tính theo bảng trừ thực tế. Số âm nghĩa là thực tế cao hơn. |
| G10 | `=SUM(G14:G20)` | Tổng khối nợ thứ hai. |
| C23 | `=SUM(C5:C20)` | Tổng khối đang nợ, không tham chiếu cột đã trả. |
| C25 | `=SUM(C27:C300)` | Chi kỳ tháng 11. |
| K25 | `=SUM(K26:K188)` | Chi kỳ tháng 10, bắt đầu từ dòng 26. |
| S47 | `=SUM(S33:S43)` | Tổng khoản dự tính. |
| T31 | `=S31-S47` | Lấy cơ sở nhập tay trừ toàn bộ dự tính. |
| TÍnh toán tiếng Anh!C11 | `=SUM(C15:C28)` | Bảng dự chi riêng tháng 11/2026. Chưa thấy công thức nối với Trang tính1. |

### Những điểm ảnh hưởng đến thiết kế

- **Kỳ báo cáo (Q01, Q08).** I26:I179 có ngày từ 28/09 đến 27/10, A27:A214 từ 27/10 đến 29/11, E27:E166 từ 29/11 đến 28/12 năm 2026. Đây là các ngày đã ghi, chưa chắc là biên kỳ. Các giao dịch khác nhau có thể cùng ngày và khác kỳ. Ví dụ A213 và E27 cùng ngày 29/11. SUM dựa trên vị trí dòng, bỏ qua ngày, màu và nội dung. Khi chuyển lịch sử, giữ kỳ của khối gốc và chỉ kế thừa ngày trong cùng khối sau khi xác nhận.
- **Đối soát (Q02, Q03).** F2 là số lưu động nhập đầu kỳ. Trong bản xuất, F2 và I8 bằng nhau nên chênh lệch J8 bằng thu trừ chi. Khi hai số khác nhau, dùng đầy đủ công thức BR07. F4 ghi 28/08 nhưng không tham gia công thức.
- **Thu, tiết kiệm và nợ (Q04, Q05).** K13:K16 cộng cả lãi, tiền được trả lại và khoản chuyển vào tiết kiệm. Khoản cho mượn ở C87 cũng nằm trong tổng chi tháng 11. Chủ dự án xác nhận C13 là dư nợ hiện tại. Cột D ghi lịch sử trả, không trừ thêm vào C13.
- **Dự tính (Q06).** S31 là giá trị nhập trực tiếp. T31 chưa liên kết với các giao dịch đã thanh toán. BR06 đề xuất theo dõi phần chưa chi để tránh trừ hai lần.
- **Lịch sử và nhóm chi (Q07).** M2:S19 lưu số liệu thủ công, xen lẫn số và văn bản có ký hiệu tiền. N18, N19 khớp K25, C25 tại lần kiểm tra này. O19 là số nhập riêng, chưa có liên kết với J8. Tiền điện Q19 khớp C105 đã nằm trong C25. Cộng Q19 lần nữa vào tổng tháng 11 sẽ tính trùng khoản điện. Các vùng SUM có điểm dừng cố định nên dòng nhập sau giới hạn có thể bị bỏ sót.

## 2. Quy tắc nghiệp vụ đề xuất

Các BR dưới đây là thiết kế dự kiến. Mục 5 liệt kê các quyết định còn mở. Chỉ coi quy tắc phụ thuộc Q là đã chốt sau khi chủ dự án xác nhận.

### BR01 — Tiền và kỳ báo cáo

- Dùng VND nguyên, hiển thị theo định dạng Việt Nam. Nhập số tiền dương, loại giao dịch quyết định chiều tiền. Số dư và chênh lệch có thể mang dấu.
- **Đã chốt Q01.** Người dùng bấm **Chuyển kỳ mới** khi muốn kết thúc kỳ hiện tại. Kỳ tiếp tục qua đầu tháng hoặc ngày nhận lương cho tới khi bấm nút. Mỗi giao dịch có ngày phát sinh theo giờ Việt Nam và thuộc đúng một kỳ.
- **Đã chốt Q14.** Ngày trên sổ, biểu mẫu và báo cáo hiển thị theo dạng `dd/mm/yyyy`, ví dụ `29/12/2026`. Ô ngày cho nhập trực tiếp hoặc chọn từ lịch. Bộ chọn kỳ hiển thị `mm/yyyy`. Máy chủ lưu ngày nghiệp vụ theo `yyyy-mm-dd`.
- **Đã chốt Q15.** Sổ cho nhập bù ngày đã qua và ghi trước ngày tương lai với thu, chi và chuyển giữa các tài khoản lưu động. Kỳ của giao dịch là kỳ đang nhập, ví dụ kỳ 01/2027 có thể ghi ngày 28/12/2026 và 01/01/2027. Khoản tương lai xuất hiện trong tổng đã ghi của kỳ. Số dư tài khoản và đối soát theo ngày chỉ tính các giao dịch đã tới ngày phát sinh tại mốc đang xem. Lãi, giao dịch tiết kiệm và công nợ dùng phạm vi ngày của nghiệp vụ tương ứng.
- **Đề xuất thao tác.** Mặc định chọn kỳ đang dùng khi nhập. Cho phép chọn kỳ khi nhập bù vào ngày chuyển kỳ. Giữ kỳ đã gán khi sửa ngày, chỉ chuyển giao dịch khi người dùng chọn lại kỳ. Tính số dư theo ngày thực tế và tổng thu chi theo kỳ đã gán. Khi đổi kỳ của một giao dịch, tính lại báo cáo cả hai kỳ.

### BR02 — Tài khoản và sổ giao dịch

- Tạo, đổi tên, ngừng sử dụng tài khoản ngân hàng, tiền mặt, ví điện tử và tiết kiệm. Giữ lịch sử tài khoản đã ngừng dùng. Khai báo số dư tại đầu ngày bắt đầu theo dõi. Khi nhập bù trước mốc này theo Q15, sổ tính giao dịch theo kỳ đã chọn và tính biến động số dư của từng tài khoản từ ngày bắt đầu theo dõi. Ví dụ số dư khai báo ngày 29/12 đã bao gồm các khoản đến hết 28/12, nên khoản chi nhập bù ngày 28/12 không trừ số dư tài khoản lần nữa.
- Thanh số dư trên sổ ẩn tài khoản đã ngừng có số dư bằng 0 đ. Có thể tra các tài khoản đó trong mục Tài khoản.
- **Đã chốt Q13.** Trong mục Tài khoản, tài khoản tạo nhầm có thể xóa vĩnh viễn khi đã ngừng, số dư bằng 0 đ và chưa có giao dịch hoặc chỉ có giao dịch đã hủy. Hộp xác nhận ghi tên tài khoản và số giao dịch đã hủy sẽ xóa cùng. Hủy xác nhận giữ nguyên dữ liệu. Máy chủ kiểm tra lại khi xác nhận và giữ các tài khoản có dữ liệu đối soát hoặc số dư chuyển tiếp từ kỳ đã xóa chi tiết.
- Nhập, xem, lọc, sửa và hủy giao dịch. Mỗi dòng có ngày, loại, tài khoản, số tiền, nội dung, nhóm khi cần và ghi chú tùy chọn. Khi nhập liên tiếp, giữ ngày vừa chọn và hiển thị rõ ngày ở từng dòng sau khi lưu.
- **Đã chốt một phần Q07.** Người dùng tự đánh dấu hoặc bỏ dấu nổi bật cho khoản chi. Dấu lưu cùng giao dịch, không theo ngưỡng số tiền và chỉ dùng để nhận biết dòng chi trong sổ. Ví dụ đánh dấu khoản thay lốp xe để dễ thấy khi cuộn, số dư và tổng chi vẫn tính như trước.
- Số dư cuối ngày = số dư đầu ngày + tổng tiền vào − tổng tiền ra. Số dư đầu ngày tiếp theo bằng số dư cuối ngày trước. Số dư khởi tạo nằm ngoài thu chi.
- **Đã xác nhận Q02.** Khi bắt đầu mỗi kỳ, người dùng tự nhập số lưu động đầu kỳ F2. Lưu riêng cho kỳ đó, phân biệt chưa nhập với 0 đ. Nhập hoặc sửa F2 chỉ thay đổi cơ sở tính E5 của kỳ này. Giữ nguyên số dư từng tài khoản, số thực tế đã đo và lịch sử giao dịch. Nếu chưa nhập F2, hiển thị “Chưa nhập số lưu động đầu kỳ” tại phần tính E5 và J8.
- Mỗi giao dịch chỉ ghi một lần. Gửi lại cùng một yêu cầu lưu phải cho cùng kết quả. Sửa hoặc hủy phải cập nhật đồng thời các số dư, dư nợ, dự tính và báo cáo liên quan. Loại dòng đã hủy khỏi phép tính.

### BR03 — Phân loại dòng tiền

| Nghiệp vụ | Tài khoản nguồn | Tài khoản nhận | Hạch toán thu chi đề xuất |
| --- | --- | --- | --- |
| Thu nhập, lãi thực nhận | — | Tăng | Thu một lần |
| Chi tiêu | Giảm | — | Chi một lần |
| Chuyển nội bộ, gửi hoặc rút gốc tiết kiệm | Giảm | Tăng | Loại khỏi thu chi, tổng các tài khoản giữ nguyên |
| Cho vay hoặc trả gốc đã vay | Giảm | — | Chỉ thay đổi tiền và công nợ |
| Đi vay hoặc thu hồi gốc cho vay | — | Tăng | Chỉ thay đổi tiền và công nợ |

Chuyển khoản cần hai tài khoản khác nhau, cùng số tiền, lưu nguyên tử. Nếu chuyển sang tiết kiệm, tiền lưu động giảm và tiết kiệm tăng. Q04 và Q05 quyết định cách trình bày gốc và lãi.

### BR04 — Tiết kiệm

Theo dõi từng khoản bằng một tài khoản tiết kiệm. Xem số dư từng khoản, tổng gốc đang gửi và lịch sử gửi, rút, nhận lãi. Ghi lãi vào tài khoản thực nhận. Nếu lãi nhập gốc, tăng số dư tiết kiệm một lần và phân biệt phần lãi với gốc gửi. Chờ Q04 về cách ghi nhận lãi và số dư ban đầu.

Phase 3 ghi theo số thực nhận. Khi tạo khoản tiết kiệm đã có, nhập số dư tại ngày bắt đầu theo dõi. Gửi và rút gốc dùng giao dịch chuyển giữa hai tài khoản, cập nhật cả hai số dư. Ghi lãi cần chọn tài khoản thực nhận. Nhận lãi vào ví chỉ tăng số dư ví, đồng thời gắn khoản lãi với sổ tiết kiệm để tra lịch sử. Màn hình hiển thị số dư hiện tại cùng tổng gốc đã gửi, đã rút và lãi đã ghi từ lúc theo dõi. Tự tính lãi, kỳ hạn và phân tách gốc/lãi có sẵn chờ Q04.

**30/12/2026.** Khi mở hoặc tải lại sổ, Tiết kiệm hiển thị trạng thái khóa. Bấm vào mục và nhập đúng mã để xem số dư, tài khoản và lịch sử tiết kiệm. Ví dụ khi tải lại trang sau khi xem số dư, mục này yêu cầu nhập lại mã. Tổng thu chi cả kỳ vẫn tính theo đầy đủ giao dịch. Chỉ lưu `SAVINGS_PIN` và `SAVINGS_SESSION_SECRET` trong biến môi trường phía máy chủ.

### BR05 — Công nợ

Theo dõi riêng khoản phải thu và phải trả theo đối tác, ngày mở, gốc và lịch sử thanh toán. Dư gốc = dư khi bắt đầu theo dõi + gốc phát sinh − gốc đã thanh toán kể từ mốc theo dõi. Khoản mới ghi phát sinh qua giao dịch. Cho phép trả từng phần, tất toán khi dư bằng 0. Chặn trả vượt dư và thao tác sửa hoặc hủy khiến dư âm tại bất kỳ ngày nào.

**Đã chốt một phần Q05.** Khoản vay mua xe là khoản phải trả. Nếu bắt đầu tại mốc xác nhận, ghi dư đầu bằng dư gốc còn lại tại mốc đó và chỉ tính các lần trả sau mốc. Nếu giữ lịch sử, đối chiếu dư tại mốc xác nhận và chỉ ghi nhận mỗi lần trả một lần. Không suy ra gốc vay ban đầu từ cột D.

Trong mục Công nợ, “Dư nợ đã có” ghi số gốc còn lại mà không làm thay đổi tiền trong tài khoản. “Phát sinh khoản mới” tạo khoản nợ và giao dịch giải ngân trong cùng transaction. “Trả gốc” hoặc “Thu gốc” cho chọn ngày, tài khoản và số tiền từng lần. Khi dư gốc bằng 0, hiện “Đã tất toán”. Sửa hay hủy lấy đúng kỳ của giao dịch gốc. Ví dụ ghi dư phải trả 9.000.000 đ rồi trả 1.000.000 đ thì dư còn 8.000.000 đ và tài khoản chi giảm 1.000.000 đ. Lãi vay, kỳ hạn và chiều khoản G10 chờ Q05.

### BR06 — Dự tính chi

Lập, sửa, hủy từng khoản dự tính theo kỳ với nội dung, số tiền và ghi chú. Lập kế hoạch chưa làm giảm số dư. Khi thanh toán, liên kết giao dịch chi với khoản dự tính. Cho phép nhiều lần thanh toán. Phần chưa chi từng khoản = lớn hơn giữa 0 và (dự tính − tổng chi đã liên kết). Hiển thị riêng số vượt dự tính. Hủy giao dịch khôi phục phần chưa chi tương ứng. Chỉ hủy kế hoạch còn liên kết sau khi xử lý liên kết, giữ lịch sử chi thực tế.

Khi thêm hoặc sửa dự tính, ô số tiền tự chèn dấu chấm phân cách hàng nghìn lúc nhập. Ví dụ gõ `100000` sẽ thấy `100.000` và lưu 100.000 đ.

Thêm hoặc sửa dự tính có ô **Ngày dự tính** tùy chọn, cho nhập theo dạng `dd/mm/yyyy` hoặc chọn bằng lịch. Có thể để trống hoặc xóa ngày đã lưu. Ngày dự tính chỉ dùng để tham khảo, kỳ vẫn xác định theo kỳ người dùng đã chọn.

Popup Dự tính chi hiển thị mỗi khoản một dòng với số dự tính, đã chi và còn lại. Khi chi vượt, số vượt xuất hiện cùng cột Còn lại. Trên điện thoại, tên khoản và menu thao tác nằm trên hàng số tiền.

Hiện ngày dự tính ngay dưới số tiền ở cột **Dự tính (đ)** và ngày đã chi ngay dưới số tiền ở cột **Đã chi (đ)** theo dạng `dd/mm/yyyy`. Ngày đã chi lấy từ các giao dịch chi đang liên kết. Mỗi ngày khác nhau hiện trên một dòng ngay khi chi tiết đang thu gọn. Dùng dấu “—” khi chưa có ngày tương ứng.

Nút chuông cạnh bộ chọn kỳ trên Sổ thu chi của kỳ đang mở hiện số khoản còn tiền chưa chi và có ngày dự tính là ngày mai theo giờ Việt Nam. Bấm chuông để xem ngày, tên khoản, số tiền còn lại và nút mở **Dự tính chi**. Số đếm và danh sách cập nhật khi lưu thay đổi hoặc sang ngày mới. Mở danh sách ngay dưới chuông để bảng sổ giữ nguyên vị trí.

Theo Q06, số có thể chi dự kiến = số lưu động theo sổ tại mốc xem − tổng phần chưa chi trong kỳ. Hiển thị số âm khi thiếu tiền. Không trừ lần nữa khoản đã chi.

Trong Phase 4, chọn kỳ trên sổ rồi mở **Dự tính chi**. Tạo dự tính, chọn **Liên kết khoản chi** và chọn một khoản chi chưa có liên kết trong kỳ đó. Có thể gắn nhiều khoản chi vào một dự tính. Mỗi khoản chi chỉ gắn với một dự tính. Gỡ liên kết giữ nguyên giao dịch và số dư tài khoản. Sửa số tiền làm cập nhật số đã chi. Khi đổi loại giao dịch sang loại khác hoặc hủy giao dịch, khoản đó rời tổng dự tính.

Chỉ cộng các khoản chi hợp lệ của toàn kỳ khi tính đã chi, còn lại và vượt dự tính. Bộ lọc của bảng thu chi không thay đổi các số này. Mỗi dự tính có phần còn lại tối thiểu bằng 0. Phần vượt của một dự tính không bù phần còn lại của dự tính khác. “Số có thể chi theo bảng” dùng số còn lại E5 của kỳ trừ phần dự tính chưa chi. Hiển thị dấu “—” khi chưa nhập F2. Chờ Q06 xác nhận nguồn S31 của bảng cũ và cách chuyển dự tính sang kỳ sau.

### BR07 — Đối soát

Đối soát tổng tiền lưu động theo bảng gốc tại cùng một mốc trong kỳ, chỉ lấy các giao dịch thuộc kỳ đã chọn đến mốc đó.

| Chỉ tiêu | Cách tính |
| --- | --- |
| Thu thêm (G5) | Cộng các khoản thu thêm của chính kỳ đang xem. Khi chuyển dữ liệu mẫu, gán K13:K24 cho kỳ 12/2026. |
| Chi trong kỳ (G25) | Tổng các khoản chi thuộc kỳ đến mốc đối soát. |
| Thu trừ chi | G5 − G25. |
| Lưu động theo bảng (E5) | F2 + G5 − G25. |
| Lưu động thực tế (I8) | Tổng số thực tế ngân hàng, ví và Momo tại mốc đo. |
| Chênh lệch (J8) | E5 − I8 theo bảng gốc. Số dương nghĩa là thực tế thấp hơn dự tính, số âm nghĩa là thực tế cao hơn. |

Tách kết quả đối soát tổng kỳ khỏi đối soát từng tài khoản. Chỉ kết luận chênh lệch toàn kỳ khi đã nhập đủ số thực tế của các tài khoản lưu động tại mốc đo. Q04 và Q05 còn ảnh hưởng đến cách xếp các dòng chuyển tiết kiệm và hoàn gốc vào báo cáo website. Khi đối chiếu bảng cũ, giữ nguyên tổng các dòng trong vùng gốc.

Chọn ngày và nhập số thực tế cuối ngày cho từng tài khoản. Lưu số sổ tại thời điểm đối chiếu và số thực tế. Theo Q03, chênh lệch đề xuất = số sổ − thực tế. Tổng chênh lệch chỉ cộng các tài khoản đã đối chiếu cùng ngày. Hiển thị rõ tài khoản chưa nhập, phân biệt ô trống với số 0. Cho phép xem từng khoản lệch ngay cả khi tổng bằng 0.

Khi lệch, người dùng kiểm tra giao dịch và sửa sai, sau đó đối soát lại. Giữ lần đo cũ, đánh dấu cần kiểm tra lại khi sửa dữ liệu ảnh hưởng đến mốc đã đo. Việc nhập số thực tế tự nó không tạo thu chi.

Trong Phase 5, mở **Đối soát** trên sổ kỳ đang xem, chọn ngày và nhập số thực tế theo tài khoản. Bảng ở đầu sổ hiển thị ngày đo gần nhất và các số còn hợp lệ của lần đo đó. Lịch sử giữ số theo bảng, số trên sổ từng tài khoản và số thực tế tại lúc ghi nhận. Q03 vẫn cần xác nhận mốc dùng cho cột O và quy tắc điều chỉnh.

### BR08 — Thống kê tháng

Với kỳ đã xóa chi tiết, chỉ hiển thị dòng tổng hợp BR10. Báo cáo nhiều kỳ cộng tổng chi của mỗi kỳ đúng một lần, lấy từ sổ nếu còn chi tiết hoặc từ dòng tổng hợp nếu đã xóa. Khi thiếu thông tin cho các chỉ tiêu khác, ghi rõ phạm vi kỳ còn dữ liệu.

Với kỳ còn chi tiết, chọn tháng và năm, xem tổng thu, tổng chi, thu trừ chi, số dư đầu và cuối kỳ, chi theo nhóm, dự tính so với thực chi, tiết kiệm, phải thu, phải trả và chênh lệch đối soát nếu có. Mở danh sách các dòng tạo nên từng tổng. Hiển thị kỳ chưa có giao dịch với thu chi bằng 0 và số dư chuyển tiếp.

**Đã chọn bố cục B.** Bấm **Chi theo nhóm** trong Thống kê để mở báo cáo của kỳ đang xem ngay trong tab hiện tại. Trang hiển thị tổng chi ở giữa biểu đồ vòng, cùng bảng số tiền và tỷ trọng từng nhóm. Lấy dữ liệu từ các khoản chi hợp lệ của kỳ, kể cả khoản chưa phân nhóm. Khi có hơn năm nhóm, phần màu xám gộp các nhóm có mức chi thấp nhất trên biểu đồ, còn bảng liệt kê từng nhóm. Kỳ đã xóa chi tiết chỉ hiển thị tổng chi đã lưu.

Năm nhóm chi nhiều nhất lần lượt dùng xanh lá, đỏ, vàng, xanh dương và tím. Chấm màu của mỗi nhóm trong bảng khớp với lát tương ứng trên biểu đồ.

**Xuất Excel theo kỳ.** Nút **Xuất Excel** trên Sổ thu chi và trang Chi theo nhóm tải một trang `.xlsx` theo mẫu đã chọn. Hàng đầu hiển thị tháng/năm và tổng chi. Tiêu đề nền xanh gồm **Chi tiêu ngày**, **Nội dung**, **Số tiền**. Tệp lấy các khoản chi hợp lệ của toàn kỳ, sắp ngày cũ trước và chỉ hiển thị `dd/mm` ở dòng đầu của mỗi ngày. Số tiền thông thường là ô số VND có ký hiệu `đ`. Giá trị từ 16 chữ số được lưu dạng văn bản để giữ đủ chữ số. Quy tắc tô đỏ từng khoản còn chờ Q07. Với kỳ chỉ còn tổng hợp, nút trong Thống kê tải một trang có bảy cột M–S đã lưu, giữ nguyên ô trống và số 0.

**Xuất báo cáo tổng (02/01/2027).** Nút trên thanh công cụ Sổ thu chi ở máy tính tải `thu-chi-YYYY-MM.xlsx` cho kỳ đang xem, ví dụ `thu-chi-2027-01.xlsx`. Đầu tệp có Tháng, Lưu động đầu kỳ, Tổng thu, Tổng chi và Còn lại theo bảng. Còn lại bằng lưu động đầu kỳ cộng tổng thu trừ tổng chi. Hiện dấu “—” cho lưu động đầu kỳ và còn lại khi chưa nhập F2. Bảng chi tiết lấy giao dịch Thu, Chi và Chuyển hợp lệ của toàn kỳ, theo ngày tăng dần và bỏ bộ lọc trên sổ. Bảy cột là Ngày, Nội dung, Số tiền, Loại, Tài khoản, Nhóm / Nơi nhận và Ghi chú. Với khoản chuyển, hai cột tài khoản thể hiện nguồn và nơi nhận. Lãi thực nhận xếp vào Thu theo BR03. Giữ phạm vi Tiết kiệm đang khóa theo Q10. Tiêu đề bảng in đậm, ngày hiển thị `dd/mm/yyyy`, và cuối tệp nhắc lại tổng thu, tổng chi và còn lại. Số tiền ở cả ba phần hiển thị theo dạng `1.000.000 đ`, với dấu chấm phân cách hàng nghìn ở các cài đặt vùng khác nhau. Giá trị thông thường vẫn lưu kiểu số Excel, giá trị từ 16 chữ số giữ dạng văn bản để bảo toàn chữ số.

Đối với một tập tài khoản, biến động số dư bằng tất cả tiền đi vào tập trừ tất cả tiền đi ra khỏi tập. Chuyển giữa hai tài khoản trong tập triệt tiêu. Thống kê thu chi dùng BR03. Công nợ và tiết kiệm tại cuối kỳ chỉ tính đến hết kỳ đó.

### BR09 — Chuyển kỳ và tính lại số tiền

1. Đặt nút **Chuyển kỳ mới** trên trang tổng quan của kỳ đang dùng. Việc mở báo cáo kỳ khác chỉ đổi nội dung đang xem.
2. Đề xuất lấy ngày bấm nút theo giờ Việt Nam làm ngày chuyển, gợi ý nhãn tháng kế tiếp, kể cả từ tháng 12 sang tháng 1 năm sau. Hiển thị tổng thu thêm, tổng chi, số còn lại theo bảng, số thực tế và chênh lệch của kỳ cũ nếu đủ dữ liệu. Cho nhập F2 kỳ mới ngay tại bước này (Q02, Q09).
3. Khi chuyển thành công, lưu kỳ cũ để tra cứu và mở kỳ mới cho lần nhập tiếp theo. Hai giao dịch trước và sau khi bấm có thể cùng ngày. Giữ nguyên kỳ của các dòng đã lưu.
4. Tính lại các chỉ tiêu dưới đây. Khi thêm, sửa hoặc hủy giao dịch, cập nhật các tổng liên quan của đúng kỳ.

| Khoản | Khi bắt đầu kỳ mới |
| --- | --- |
| Thu thêm G5 và chi G25 | Bắt đầu từ 0 đ. Chỉ cộng giao dịch của kỳ mới. |
| Lưu động theo bảng E5 | Bằng F2 mới khi chưa có thu chi. Sau đó tính F2 + G5 − G25. |
| Tài khoản, tiết kiệm, công nợ | Giữ số dư đang có, kể cả phần nợ chưa trả. Chuyển kỳ không tạo thêm thu, chi, khoản vay hay lần trả nợ. |
| Đối soát I8 và J8 | Lưu kết quả cũ ở kỳ cũ. Chờ đủ số thực tế kỳ mới để tính chênh lệch theo BR07. |
| Dự tính chi | Chờ Q06 xác nhận khoản nào chuyển tiếp. Phần đã thanh toán chỉ tính một lần. |

### BR10 — Xóa chi tiết kỳ cũ, giữ tổng hợp

**Đã chốt 28/12/2026 (Q11) và 29/12/2026 (Q12).** Trong Thống kê, người dùng có thể chọn bất kỳ kỳ đã đóng nào và bấm “Xóa chi tiết kỳ”. Sau khi xóa, chỉ giữ một dòng báo cáo theo ảnh M–S cho mỗi tháng/năm. Kỳ hiện tại và kỳ đã xóa chi tiết không thể chọn để xóa. Chuyển kỳ theo BR09 chỉ đóng kỳ cũ.

| Cột | Nhãn | Giá trị lưu |
| --- | --- | --- |
| M | Kỳ | Tháng và năm của kỳ đã gán, ví dụ 11/2026. |
| N | Tổng cộng chi tiêu tháng | Toàn bộ khoản chi hợp lệ của kỳ theo BR03, bỏ mọi bộ lọc. Kỳ không chi có tổng 0 đ. |
| O | Chênh lệch bảng tính | Số có dấu. Gợi ý từ BR07 nếu đủ dữ liệu, chờ Q03 xác nhận mốc và chiều trừ. |
| P | Xăng xe Future | Số tiền theo kỳ, chờ Q07 về cách phân loại. |
| Q | Điện | Tiền điện của kỳ. |
| R | Nước | Tiền nước của kỳ. |
| S | Phát sinh | Chi phát sinh của kỳ. |

1. Dùng dữ liệu của kỳ đã chọn, kể cả khi đang lọc. Hiển thị kỳ, số dòng sắp xóa, bảy cột sẽ giữ và cảnh báo mất chi tiết vĩnh viễn. Cho kiểm tra và nhập các ô O–S trước khi xác nhận. Có thể chọn dùng chênh lệch BR07 của lần đối soát gần nhất nếu đủ dữ liệu và còn hợp lệ. Ô trống nghĩa là chưa có số liệu, hiển thị “—”. Số 0 là giá trị đã biết. Giữ dấu chênh lệch. Không cộng các cột O–S vào N. Hủy thì giữ nguyên mọi dữ liệu.
2. Chỉ khi bấm **Xóa chi tiết và giữ tổng hợp**, kiểm tra lại trạng thái cùng phiên bản kỳ. Nếu dữ liệu đã thay đổi, yêu cầu xem lại. Ghi tổng hợp, bảo toàn số dư và xóa các giao dịch, diễn giải, ghi chú, kế hoạch, đối soát của đúng kỳ đã chọn trong một transaction. Xóa cả dòng đã hủy của kỳ đó. Không lưu bản sao các dòng chi tiết trong lịch sử ứng dụng. Bản sao lưu trước thời điểm xóa có thể còn dữ liệu cho đến khi hết hạn. Nếu lỗi thì hoàn tác toàn bộ. Gửi lặp không tạo dòng trùng hoặc điều chỉnh số dư lần hai.
3. Giữ sổ kỳ khác, tài khoản, tiết kiệm và công nợ đang theo dõi. Gộp biến động trong khoảng ngày của kỳ tại ngày đóng. Với giao dịch hợp lệ ngoài khoảng ngày theo Q15, gộp riêng theo ngày phát sinh để giữ đúng số dư ở các mốc còn lại. Nếu có liên kết ngoài kỳ chưa xử lý hoặc giao dịch ngoài khoảng ngày thuộc nghiệp vụ bị giới hạn, chặn xóa và nêu lý do.
4. Hiển thị “Chỉ còn tổng hợp” trong Thống kê. Khóa sửa, mở chi tiết, nhập bù và chuyển giao dịch vào kỳ này. Kỳ có cùng ngày chuyển với kỳ khác được phân biệt bằng ID kỳ.

## 3. Giao diện và vận hành

### UI01 — Sổ thu chi quen thuộc như Excel

- Mở website vào sổ kỳ đang dùng. Phía trên có bộ chọn kỳ và nút “Chuyển kỳ mới” theo BR09. Việc xem lại kỳ cũ tách khỏi thao tác chuyển kỳ.
- Đặt bảng tổng hợp gọn ngay trên sổ. Hiển thị “Lưu động đầu kỳ”, “Thu thêm”, “Đã chi”, “Còn lại theo bảng”, “Thực tế” và “Chênh lệch” theo BR07. Dùng tên tiếng Việt để người dùng hiểu mà không cần nhớ địa chỉ ô. Tổng thu và tổng chi mở được danh sách các dòng tương ứng.
- Trên máy tính, gom Tiết kiệm, Công nợ, Dự tính chi, Đối soát và Thống kê vào **Công cụ tài chính**. Khối này đóng khi mở hoặc tải lại sổ để bảng thu chi hiện gần đầu trang. Bấm tiêu đề để mở hoặc đóng khối.
- **Mẫu mobile 31/12/2026.** Tiêu đề Sổ thu chi đi cùng bộ chọn kỳ. Thẻ xanh hiện số dư tài khoản lưu động ở kỳ đang mở, hoặc số còn lại theo bảng ở kỳ đã đóng, cùng tổng thu và tổng chi. Sau thẻ có bốn lối tắt Tài khoản, Dự tính, Công nợ và Đối soát. Dưới cùng là thanh Sổ thu chi, Thống kê, nút **+**, Tài khoản và Thêm. Mục Thêm mở Tiết kiệm, xuất Excel, các số đối soát và chuyển kỳ khi kỳ đang mở.
- Trên máy tính, mỗi giao dịch là một dòng. Ưu tiên các cột quen thuộc Ngày, Nội dung, Số tiền, Ghi chú. Đặt Loại, Tài khoản và Nhóm ngay trong dòng nhập. Cố định tiêu đề khi cuộn, căn phải tiền VND, dùng chữ số có độ rộng bằng nhau và đường phân cách mảnh. Phân biệt ô có thể sửa với ô tổng tự tính.
- Dùng chung cách trình bày ngày, số tiền, tổng và trạng thái cho tài khoản, tiết kiệm, công nợ, dự tính chi, đối soát và thống kê. Chỉ dùng màu làm tín hiệu bổ sung cho nhãn chữ.

### UI02 — Nhập và sửa nhanh

- **Đã xác nhận 28/12/2026.** Khi bấm Enter tại dòng mới, ứng dụng chờ MongoDB xác nhận lưu rồi đặt con trỏ ở cùng cột của dòng mới kế tiếp. Ví dụ bấm Enter ở “Số tiền” sau khi điền 35.000 đ sẽ để sẵn ngày và tài khoản vừa dùng, đặt con trỏ vào ô “Số tiền” trống ở dòng kế tiếp. Nếu mất phản hồi, giữ nguyên dòng đang nhập và gửi lại cùng mã yêu cầu khi thử lại.

- **Đã chốt 28/12/2026.** Bấm một lần vào ô giao dịch trên máy tính để nhập hoặc sửa tại chỗ. Chọn sẵn giá trị cũ để gõ đè. Enter hoặc rời ô xác nhận thay đổi hợp lệ. Esc khôi phục giá trị trước khi sửa. Ô đầu kỳ F2 cho nhập trực tiếp, ô tổng theo ngày và cả kỳ tự tính. Ví dụ đổi 35.000 đ thành 45.000 đ làm tổng ngày và tổng chi cả kỳ tăng 10.000 đ.

- Trên máy tính, nhập ngay tại dòng mới. Dùng Tab và Shift+Tab để tiến, lùi giữa các ô, Enter ở bất kỳ cột nào để lưu dòng hợp lệ và xuống cùng cột ở dòng kế tiếp, Esc để hủy phần đang sửa. Giữ ngày và tài khoản vừa nhập ở dòng mới, xóa nội dung, số tiền và ghi chú. Khi sửa dòng đã lưu, Enter chuyển xuống cùng cột ở giao dịch hiển thị tiếp theo, bỏ qua tiêu đề ngày và dòng bị lọc. Nếu thiếu dữ liệu hoặc lưu lỗi, giữ bản nháp và chỉ rõ ô cần sửa. Cho sửa trực tiếp tại dòng đã lưu. Hiển thị rõ ô đang nhập và trạng thái đang lưu, đã lưu hoặc lỗi.
- Mặc định ngày hiện tại khi bắt đầu nhập kỳ đang dùng. Giữ ngày và tài khoản vừa chọn khi nhập liên tiếp, xóa nội dung và số tiền sau khi lưu thành công. Khi chuyển kỳ, hiển thị kỳ mới và ngày mới trước lần nhập tiếp theo. Giữ nguyên bản nháp khi lưu lỗi và đưa con trỏ tới trường cần sửa. Chỉ tính vào tổng một lần khi lưu thành công.
- **Đã xác nhận 30/12/2026.** Dòng nhập trên máy tính nằm cuối nhóm hôm nay khi mở kỳ đang dùng. Ví dụ dòng nhập ngày 30/12 nằm sau các giao dịch ngày 30/12 và trước nhóm ngày 29/12. Ngày chưa có giao dịch vẫn hiện chỗ nhập. Khi lưu một khoản với ngày khác, dòng nhập tiếp nằm cuối nhóm của ngày vừa lưu.
- Trên điện thoại, nhóm giao dịch theo ngày, mỗi dòng hiện nội dung, nhóm hoặc loại giao dịch, tài khoản và số tiền. Tìm kiếm và lọc mở từ tiêu đề Giao dịch. Chạm dòng để sửa, dùng nút **+** để nhập với bàn phím số. Chỉ hiện trường phù hợp với nghiệp vụ. Tránh cuộn ngang toàn trang.
- **Đã xác nhận 31/12/2026.** Nút **Lưu** của popup thêm giao dịch trên điện thoại đóng popup sau khi lưu thành công. Ví dụ lưu khoản cà phê sẽ quay về danh sách; bấm **+** để nhập khoản khác với cùng ngày và tài khoản. Nếu lưu lỗi, popup giữ nguyên dữ liệu để thử lại.
- **Đã xác nhận 31/12/2026.** Trên điện thoại, nút **+** mở bảng nhập trượt lên từ đáy. **Bổ sung 01/01/2027.** Cuộn trong bảng đến cuối phần nhập để bấm **Lưu**, kể cả khi bàn phím đang mở.
- **Bàn phím trên PWA 01/01/2027.** Giữ khung bảng toàn màn hình khi bàn phím mở. Tiêu đề bám vào đầu vùng nhìn thấy. Vùng nhập co lại và chỉ tự cuộn đủ để thấy ô đang nhập, ví dụ khi chạm vào Ghi chú.
- **Đã xác nhận 31/12/2026.** Bảng thêm giao dịch phủ toàn bộ vùng hiển thị trên điện thoại. Vuốt xuống từ tay nắm hoặc tiêu đề để đóng, ví dụ vuốt để quay về sổ rồi bấm **+** sẽ thấy lại bản nháp đang nhập. Phần nhập vẫn cuộn được khi cần và ẩn thanh cuộn.
- **Đã xác nhận 01/01/2027.** Trên điện thoại, các hộp thoại của sổ mở từ đáy và vuốt xuống từ tiêu đề để đóng. Sửa giao dịch mở toàn màn hình. Các công cụ và hộp xác nhận cao theo nội dung và cuộn khi cần. Ví dụ từ **Thêm**, chọn **Chuyển kỳ mới** sẽ mở bảng chuyển kỳ, đóng bảng này sẽ quay lại **Thêm**.
- **Khoản chi nổi bật.** Bấm ngôi sao ở cột thao tác trên máy tính. Trên điện thoại, bật **Đánh dấu nổi bật** khi thêm hoặc sửa khoản chi, rồi bấm lưu. Theo xác nhận ngày 01/01/2027, dòng có dấu dùng nền đỏ nhạt và chữ đen in đậm toàn dòng trên cả hai giao diện. Danh sách điện thoại kèm nhãn **Nổi bật** để nhận biết bằng chữ.

### UI03 — Quy trình thiết kế và kiểm tra

Áp dụng quy trình thiết kế ứng dụng web của [evondevKit](https://evondev-uiux.vercel.app/) cho Manage-money. Khi bắt đầu thiết kế, rà soát giao diện và thành phần hiện có, trình bày mục tiêu và thao tác chính để chủ dự án duyệt. Sau đó đưa 2–3 bản phác thảo bố cục có thể xem trên trình duyệt, dùng nội dung tiếng Việt và số tiền giả. Ưu tiên phương án A với bảng tổng hợp phía trên và sổ nhập bên dưới. Phương án B đặt tổng hợp bên cạnh sổ trên màn hình rộng. Chờ chủ dự án chọn bố cục trước khi dựng giao diện hoàn chỉnh.

Kiểm tra ở 375, 768, 1024, 1280 và 1440 px theo evondevKit, thêm 360 px theo yêu cầu dự án. Thử nội dung dài, số tiền hàng tỷ, số âm, dữ liệu trống và lưu lỗi. Đảm bảo chữ thường có độ tương phản tối thiểu 4,5:1, điều hướng được bằng bàn phím, thấy rõ ô đang chọn và đọc đủ số tiền ở mọi khổ màn hình.

### UI04 — Tổng chi theo ngày (đã chọn A)

- Chủ dự án chọn A ngày 28/12/2026. Giữ bảng rộng, tổng hợp phía trên và tiêu đề “Đã chi cả kỳ”. Trước mỗi nhóm giao dịch cùng ngày trong kỳ, đặt một dòng nền nổi bật “Đã chi ngày DD/MM/YYYY” kèm số tiền đậm căn theo cột Số tiền. Điện thoại hiển thị dòng tổng ngay trên danh sách của ngày.
- Trên máy tính, ưu tiên “Đã chi cả kỳ” bằng nền cam đậm, chữ trắng và số tiền lớn nhất trong bảng tổng hợp. Trên điện thoại, hiện “Tổng chi” trong thẻ xanh. Cộng toàn bộ khoản chi hợp lệ trong kỳ, giữ nguyên tổng khi lọc hoặc tìm kiếm.
- Cộng các giao dịch chi hợp lệ theo BR03 của đúng ngày và kỳ đang xem. Thu cùng ngày không bù trừ vào tổng chi. Loại giao dịch đã hủy. Tính lại khi thêm, sửa, hủy hoặc đổi ngày, kỳ. Mỗi giao dịch chỉ tính một lần, các dòng tổng không phải giao dịch.
- Đề xuất khi lọc tài khoản hoặc tìm kiếm, ghi “Chi đã lọc” theo các dòng còn thấy và giữ tổng cả kỳ ở trên. Ẩn dòng tổng chi khi chỉ xem thu.

### UI05 — Quản lý kỳ cũ

[Xem bản mẫu](docs/phase-1/wireframe.html?view=summary) qua nút Thống kê. Xác nhận trên bản mẫu chỉ mô phỏng thay đổi trạng thái bằng dữ liệu giả.

Trong Thống kê, đặt bảng tổng hợp theo UI01. Căn phải số tiền, làm nổi bật tổng chi. Tách nút xóa khỏi “Chuyển kỳ mới”. Trên điện thoại, luôn thấy kỳ và tổng chi, chạm để xem các số còn lại và thao tác. Hộp xác nhận ghi rõ tháng/năm và phần dữ liệu sẽ mất. Nút Hủy được chọn mặc định.

### UI06 — Sổ thu chi native cho iPhone (đã ngừng)

**Đã chốt 31/12/2026.** Dùng PWA theo UI07 làm bản iPhone chính. Bản Xcode và API riêng của bản native đã được gỡ. UI06 và AT23 được lưu để tra cứu quá trình triển khai.

**Đã chốt 31/12/2026.** Dùng React Native, Expo và thư viện React Native Paper cho bản iPhone đầu tiên, theo bố cục Sổ thu chi mobile web đã duyệt. Hiển thị kỳ, số dư, đã chi cả kỳ, tổng chi từng ngày và danh sách giao dịch. Giữ ngày và tài khoản khi người dùng chọn “Lưu và nhập tiếp”. Ví dụ sau khi ghi một khoản chi hôm nay bằng Tiền mặt, app chuẩn bị dòng tiếp theo với cùng ngày và tài khoản.

App gọi API Next.js trên Vercel để đọc và ghi cùng bộ dữ liệu với web. API tái sử dụng kiểm tra và phép tính BR hiện có, lưu VND nguyên và giữ kiểm tra phiên bản khi sửa hoặc hủy. Yêu cầu lưu lại cùng mã tránh ghi trùng. Phạm vi đầu tiên gồm Sổ thu chi, xem nhanh các công cụ và mở web để quản lý chi tiết. Phần Tiết kiệm tiếp tục dùng mã trên web theo Q10. Schema MongoDB hiện có dùng chung cho cả hai ứng dụng.

### UI07 — Cài Sổ thu chi từ Safari

**Đã chốt 31/12/2026.** Sổ thu chi web cài được vào màn hình chính iPhone với tên Manage-money và biểu tượng quyển sổ theo favicon của website. Khi chọn mở dưới dạng ứng dụng web, biểu tượng mở Sổ thu chi trong cửa sổ độc lập. Sổ dùng trực tiếp tên miền Production và dữ liệu hiện có theo Q10. Ví dụ khoản chi lưu bằng đường mở từ màn hình chính sẽ xuất hiện khi mở lại cùng kỳ trên web. Các thao tác đọc và ghi cần kết nối Internet.

**Cập nhật PWA, 31/12/2026.** Khi mở hoặc quay lại app, mỗi phút trong lúc đang mở và khi có lại Internet, so mã bản đang chạy với mã tại tên miền chính thức trên Vercel. Khi mã thay đổi, hiển thị thông báo và nút “Cập nhật ngay”. Nút tải lại địa chỉ đang xem sau khi phần nhập và lưu đang dở đã được xử lý. Ví dụ khi xem các khoản chi của kỳ 01/2027, bấm cập nhật sẽ mở bản mới cùng kỳ và bộ lọc chi.

### Vận hành

Website mở sổ chung trực tiếp theo Q10. Chạy Next.js trên 127.0.0.1 khi dùng máy cá nhân. Nếu dùng VPS, giới hạn trong mạng riêng hoặc đường hầm cá nhân. Bất kỳ ai truy cập được website đều có thể xem, thêm, sửa và xóa dữ liệu sổ chung. Chỉ máy chủ kết nối MongoDB bằng thông tin riêng của dự án.

Trên Vercel, dùng Vercel Authentication ở mức Standard Protection để mở trực tiếp sổ từ tên miền Production và bảo vệ các liên kết triển khai khác. Bật biến hệ thống của Vercel và đặt `MANAGE_MONEY_ORIGIN` ở Production thành địa chỉ HTTPS chính thức, không có dấu `/` cuối. Lưu `MONGODB_URI` dưới dạng Secret cho Production. Tên database và collection mặc định đều là `manage-money`. Các biến môi trường được áp dụng ở lần triển khai tiếp theo.

## 4. Schema MongoDB đề xuất

Dùng MongoDB Node.js driver với MongoClient dùng lại, database riêng cho Manage-money. Dùng replica set để hỗ trợ transaction. Mỗi tài liệu có `_id` ObjectId, created_at và updated_at kiểu Date. Tham chiếu bằng ObjectId, tiền VND nguyên dùng BSON Long. Ngày nghiệp vụ dạng YYYY-MM-DD giờ Việt Nam. Dấu ? chỉ trường tùy chọn. Kiểm tra đầu vào tại máy chủ, dùng validator và chỉ mục có phiên bản.

**Cấu hình thực tế 28/12/2026 · Q10.** Database `manage-money`, collection `manage-money`. Ở Phase 1, các tên bên dưới là nhóm tài liệu dùng chung collection đã tạo. Phân biệt kỳ bằng `type = period` và giao dịch bằng `type = transaction`. Giới hạn chỉ mục duy nhất của kỳ theo loại tài liệu. Kiểm tra kết nối và mở trang chỉ đọc dữ liệu. Khi xác nhận mở kỳ lần đầu, ứng dụng tạo chỉ mục cho kỳ và ghi kỳ đầu tiên. Mọi thay đổi số dư và chuyển kỳ đều dùng kết nối máy chủ theo AGENTS.md.

| Collection | Trường nghiệp vụ | Quy tắc |
| --- | --- | --- |
| accounts | name, kind, opening_date, opening_balance, archived_at?, carryovers? | bank, cash, wallet, savings. Tên duy nhất trong tài khoản hoạt động. Mỗi kỳ đã xóa có thể đóng góp một biến động gộp. |
| periods | month_label, status, revision, starts_on?, ends_on?, opening_liquid_balance?, summary?, archive_request_id? | month_label dạng YYYY-MM duy nhất. status gồm open, closed, summary_only. Chỉ mục duy nhất có điều kiện cho status = open. Kỳ còn chi tiết lưu ngày bắt đầu, ngày kết thúc nếu đã đóng và F2 khi đã nhập. |
| categories | name, kind, archived_at? | income hoặc expense. Tên duy nhất theo loại trong nhóm đang dùng. |
| debts | counterparty, direction, opened_on, opening_principal, note?, revision, request_id, carryovers? | Lưu tài liệu có `type = debt` trong collection hiện tại. Dư đầu ≥ 0. Khoản mới có dư đầu 0 và một giao dịch giải ngân. request_id duy nhất cho loại debt. |
| planned_expenses | period_id, title, planned_amount, planned_on?, note?, cancelled_at?, revision, request_id | Lưu tài liệu `type = planned_expense` trong collection hiện tại. Thuộc một kỳ, số tiền > 0. `planned_on` là ngày dự tính tùy chọn, lưu dạng `YYYY-MM-DD`. request_id duy nhất cho loại planned_expense. Hủy khi không còn khoản chi hợp lệ liên kết. |
| transactions | occurred_on, period_id, kind, amount, from_account_id?, to_account_id?, category_id?, debt_id?, savings_id?, plan_id?, highlighted?, description, note?, request_id, voided_at? | amount > 0. request_id duy nhất cho loại transaction. Tiền lãi có thể gắn với một sổ tiết kiệm qua savings_id dù tiền vào tài khoản khác. `highlighted` là boolean, chỉ lưu `true` cho khoản chi được đánh dấu. Dữ liệu cũ thiếu trường được đọc là chưa đánh dấu. |
| reconciliations | period_id, as_of_date, checked_at, book, rows, request_id | Mỗi lần đo lưu một tài liệu `type = reconciliation`. `book` lưu E5 và `rows` lưu mã, tên, loại, số theo sổ và số thực tế của từng tài khoản. Chỉ mục Phase 5 tra theo kỳ/ngày/giờ lưu và bảo đảm request_id duy nhất trong loại tài liệu. |

### Toàn vẹn và truy vấn

- Loại giao dịch gồm income, expense, transfer, interest, lend, borrow, collect_principal và repay_principal theo BR03. Chỉ transfer có đủ hai tài khoản. Bốn loại liên quan gốc bắt buộc có debt_id và đúng chiều nợ. Chỉ expense được gắn plan_id. Kiểm tra loại nhóm tương ứng với thu chi.
- Dùng occurred_on để tính số dư theo ngày và period_id để tổng hợp theo kỳ. Lập chỉ mục theo kỳ và ngày, từng tài khoản nguồn/đích với ngày, debt_id, plan_id, nhóm chi và tài khoản với ngày đối soát.
- Kiểm tra tham chiếu tại máy chủ, chặn xóa tài liệu còn liên kết. Ghi có điều kiện theo phiên bản để tránh trả vượt nợ. Mọi thay đổi chi tiết tăng revision của kỳ liên quan trong cùng transaction. Khi chuyển kỳ, kiểm tra đúng ID kỳ đang mở và đóng kỳ cũ, tạo kỳ mới nguyên tử. Bấm lặp chỉ mở một kỳ. Khi lỗi giữ kỳ cũ.
- Khi xóa tài khoản theo BR02, kiểm tra `archived_at`, số dư, giao dịch của cả nguồn và đích, tham chiếu khoản tiết kiệm, `carryovers` và lịch sử đối soát. Xóa tài khoản cùng các giao dịch đã hủy trong một transaction và tăng `revision` của các kỳ bị xóa dòng. Gửi lặp không xóa tài khoản khác, kể cả tài khoản mới trùng tên.
- Trong Phase 3, thay đổi liên quan cùng khoản nợ hoặc tài khoản tiết kiệm được tuần tự hóa trên tài liệu tương ứng, kể cả khi hai lần ghi thuộc hai kỳ. Kiểm tra số dư theo ngày sau khi áp dụng đề xuất, rồi mới ghi. Số dư và dư gốc hiển thị được tính lại từ sổ MongoDB và số đầu sau lưu, tải lại hoặc đổi kỳ.
- Ghi liên kết `plan_id` trực tiếp trên giao dịch chi, kiểm tra dự tính đang hoạt động và cùng kỳ trong transaction. Tạo, sửa, hủy dự tính và liên kết đều tăng revision của kỳ. Khi thử lại cùng mã yêu cầu, không tạo thêm dự tính hay giao dịch.
- BR10 dùng chính tài liệu periods. Khi chuyển sang summary_only, giữ month_label và summary gồm total_expense, discrepancy, future_fuel, electricity, water, incidental. Các ô O–S chưa biết dùng null. Loại bỏ F2, mốc ngày chi tiết và mọi dòng con trong cùng transaction. Kiểm tra trạng thái kỳ khi ghi để chặn yêu cầu cũ tạo lại chi tiết.
- Theo Q12, lưu một biến động gộp cho mỗi tài khoản và mỗi khoản nợ có phát sinh trong kỳ xóa. `carryovers` dùng tháng/năm và ngày đóng kỳ để đặt số tiền vào đúng mốc, kể cả khi hai kỳ có cùng ngày. Tài khoản giữ biến động ròng, công nợ giữ tổng gốc tăng và tổng gốc đã trả. Lưu thêm mức giảm lũy kế lớn nhất theo ngày để vẫn chặn được thao tác sửa kỳ trước làm thiếu tiền tiết kiệm hoặc vượt dư gốc tại kỳ đã xóa. Ví dụ số dư gốc 5 triệu, kỳ giữa chi 1 triệu, kỳ sau thu 2 triệu thì số dư trước kỳ giữa vẫn là 5 triệu và số dư sau là 6 triệu. Giữ nguyên F2 của các kỳ còn chi tiết.

## 5. Quyết định và câu hỏi cần chủ dự án xác nhận

Các quyết định ngày 28/12/2026 được ghi cùng mã câu hỏi. Chỉ phần còn mở cần xác nhận thêm.

| Mã | Cần xác nhận | Phase |
| --- | --- | --- |
| Q01 | **Đã chốt 28/12/2026.** Người dùng bấm “Chuyển kỳ mới” để chuyển kỳ và tính lại các khoản. Ví dụ bấm giữa hai lần chi ngày 29/11 thì mỗi lần chi thuộc một kỳ. | 1 |
| Q02 | **Đã chốt 28/12/2026.** F2 nhập tay đầu kỳ. G5 là thu thêm trong chính kỳ đó. Ví dụ kỳ bắt đầu với 2.000.000 đ, thu thêm 500.000 đ và chi 300.000 đ, còn theo bảng 2.200.000 đ. | 2 |
| Q02a | **Còn mở.** F2 có thể âm không? | 2 |
| Q03 | Giữ chiều trừ J8 đã kiểm chứng cho website chứ? “Chênh lệch bảng tính” theo tháng lấy lần cuối kỳ hay tính theo cách khác? Khi lệch có cần ghi điều chỉnh riêng? | 5 |
| Q04 | Dòng “tiền chuyển vào gửi tiết kiệm” là tiền mới nhận hay chuyển giữa tài khoản của mình? Lãi ghi khi nhận hay tính theo kỳ hạn? Số dư tiết kiệm đã gồm lãi chưa? | 3 |
| Q05 | **Chốt một phần 28/12/2026.** C13 ghi dư phải trả của khoản vay mua xe. **Còn mở** — G10 là phải thu hay phải trả? Có cần theo dõi lãi vay và ngày đến hạn không? | 3 |
| Q06 | **Đã xác nhận một phần.** Theo dõi dự tính theo kỳ, cho gắn nhiều khoản chi và tính số đã chi, còn lại. **Bổ sung 01/01/2027.** Hiện ngày dự tính và ngày đã chi dưới số tiền của hai cột tương ứng. Nhắc trước một ngày qua nút chuông, ví dụ ngày 14/01 bấm chuông thấy Tiền điện còn 500.000 đ, dự tính chi 15/01. Còn mở nguồn S31, dữ liệu dự chi ở trang riêng và cách xử lý khoản trả sang kỳ sau hoặc phần chưa dùng cuối kỳ. | 4 |
| Q07 | **Đã chốt một phần 01/01/2027.** Dòng đỏ trên sổ đánh dấu thủ công khoản chi cần chú ý, ví dụ thay lốp xe. **Còn mở.** Quy tắc màu khi xuất Excel và ý nghĩa ô xanh. Xăng xe Future, điện, nước, phát sinh có nằm trong tổng chi và có thể trùng nhau không? | 2 |
| Q08 | Khi chuyển sang website, cần giữ bao nhiêu kỳ lịch sử hay chỉ nhập số dư, tiết kiệm và nợ tại ngày bắt đầu? Ô ngày trống có kế thừa ngày gần nhất trong cùng khối không? | 1 |
| Q09 | **Còn mở.** Khi bấm chuyển kỳ, bạn muốn tự nhập F2 như hiện tại hay để website điền sẵn số thực tế I8 vừa đối soát của kỳ cũ cho bạn sửa? Nếu chưa đủ số thực tế, đề xuất để trống cho nhập tay. | 2 |
| Q10 | **Đã chốt 28/12/2026.** Website mở sổ trên máy cá nhân và dùng MongoDB như save-pass-web, với database và collection cùng tên manage-money. **Bổ sung 30/12/2026.** Riêng Tiết kiệm có mã mở khóa, ví dụ tải lại sổ sẽ ẩn số dư và yêu cầu mở khóa lại. **Đã chốt 31/12/2026.** Tên miền Production mở công khai. Ví dụ người mở liên kết bằng tab ẩn danh có thể xem và nhập giao dịch mà không cần tài khoản Vercel. Quyền sửa và xóa sổ chung áp dụng cho mọi người vào được link. | 1, 3, 6 |
| Q11 | **Đã chốt 28/12/2026.** Cho xóa chi tiết kỳ cũ và chỉ giữ một dòng M–S theo ảnh. Ví dụ tháng 11/2026 còn xem tổng chi và tiền điện nhưng không mở được hóa đơn. | 5 |
| Q12 | **Đã chốt 29/12/2026.** Có thể chọn bất kỳ kỳ đã đóng nào để xóa chi tiết. Ví dụ xóa chi tiết kỳ 10/2026 vẫn giữ sổ các kỳ 09/2026 và 11/2026 cùng số dư đúng mốc của từng kỳ. | 5 |
| Q13 | **Đã chốt 29/12/2026.** Thêm thao tác “Xóa tài khoản” và hỏi xác nhận. Ví dụ một ví tạo nhầm đã ngừng, còn 0 đ và chỉ có một khoản chi đã hủy có thể được xóa cùng khoản chi đó. | 2 |
| Q14 | **Đã chốt 29/12/2026.** Hiển thị và nhập ngày theo dạng dd/mm/yyyy. Ví dụ mốc 29 tháng 12 năm 2026 hiển thị 29/12/2026, kể cả khi trình duyệt dùng tiếng Anh. **Bổ sung 02/01/2027.** Chạm biểu tượng lịch trong ô Ngày trên iPhone để chọn ngày bằng lịch của Safari. | 2 |
| Q15 | **Đã chốt 29/12/2026.** Ô ngày trên sổ hỗ trợ cả nhập bù ngày đã qua và ghi trước ngày tương lai. Ví dụ khi mở kỳ 01/2027 ngày 29/12/2026, có thể ghi ngày 28/12/2026 hoặc 01/01/2027. | 2 |

## 6. Ca nghiệm thu với dữ liệu giả

| Mã | Thao tác | Kết quả theo đề xuất |
| --- | --- | --- |
| AT01 | Đầu kỳ 1.000.000 đ, thu 500.000 đ, chi 100.000 đ, chuyển 200.000 đ sang ví ban đầu trống. Gửi lại cùng yêu cầu chuyển. | Tài khoản nguồn còn 1.200.000 đ, ví 200.000 đ, tổng 1.400.000 đ, thu 500.000 đ, chi 100.000 đ. |
| AT02 | Gửi 300.000 đ, rút 100.000 đ, nhận lãi 5.000 đ vào ví. | Gốc tiết kiệm tăng 200.000 đ, thu tăng 5.000 đ, tổng tiền tăng 5.000 đ. |
| AT03 | Cho vay 500.000 đ, thu lại 200.000 đ rồi thử thu 350.000 đ. Lặp lại theo chiều đi vay. | Mỗi trường hợp còn 300.000 đ sau lần đầu, từ chối lần vượt dư. Thu chi tiêu dùng không đổi. |
| AT04 | Dự tính 800.000 đ, có 2.000.000 đ lưu động, trả 300.000 đ rồi hủy giao dịch. Xem bảng dự tính và dùng menu thao tác trên máy tính, điện thoại. Thêm, sửa và xóa ngày dự tính, thử ngày sai và tải lại. Liên kết các khoản chi cùng ngày và khác ngày, sau đó gỡ liên kết. | Dòng dự tính hiển thị số dự tính, đã chi và còn lại theo cột. Sau trả còn dự tính 500.000 đ, sau hủy còn 800.000 đ. Số có thể chi đều là 1.200.000 đ. Ngày dự tính và ngày đã chi hiện dưới số tiền ở đúng cột, mỗi ngày đã chi hiện một lần và tự cập nhật khi gỡ liên kết. Ngày sai bị từ chối. Khoản không có ngày vẫn lưu được và hiện dấu “—” cho ngày còn trống. Đổi ngày dự tính không đổi kỳ hay số tiền. |
| AT05 | Sổ 100.000 đ, thực tế 110.000 đ. Bổ sung thu 10.000 đ đúng ngày và đo lại. | Lần đầu lệch −10.000 đ, lần sau bằng 0. Giữ được cả hai lần. |
| AT06 | Qua đầu tháng và ngày nhận lương. Bấm “Chuyển kỳ mới” giữa hai khoản chi cùng ngày. Thử bấm hai lần và thử lỗi khi tạo kỳ. | Chỉ nút chuyển kỳ mới mở kỳ tiếp theo. Bấm lặp chỉ tạo một kỳ. Khi lỗi, kỳ cũ vẫn mở. Hai khoản chi thuộc hai kỳ sau khi chuyển thành công. |
| AT07 | Mở ứng dụng từ máy cá nhân và gửi thao tác ghi từ website khác. Trên Vercel, thử tên miền chính thức khi chưa đăng nhập và kiểm tra liên kết triển khai do Vercel sinh. Thử thao tác ghi cùng nguồn với dữ liệu giả. | Sổ mở trực tiếp trên máy cá nhân và tên miền Production. Người vào tên miền chính thức có thể thao tác sổ chung. Liên kết triển khai khác vẫn qua Vercel Authentication. Yêu cầu ghi khác nguồn bị chặn và thông tin kết nối MongoDB nằm trên máy chủ. |
| AT08 | Nhập F2 đầu kỳ là 2.000.000 đ, thu thêm 500.000 đ, chi 300.000 đ. Thử thêm khoản thu 100.000 đ thuộc kỳ trước rồi sửa F2 kỳ này thành 1.800.000 đ. | E5 ban đầu là 2.200.000 đ, giữ nguyên khi thêm thu kỳ trước, sau sửa F2 còn 2.000.000 đ. Sửa F2 không tạo giao dịch. |
| AT09 | Khởi tạo khoản phải trả còn 9.000.000 đ, trước đó từng trả 3.000.000 đ. Sau mốc khởi tạo trả thêm 1.000.000 đ. | Dư lúc bắt đầu là 9.000.000 đ, sau lần trả mới còn 8.000.000 đ. Chỉ lần trả mới làm giảm tiền trong tài khoản kể từ mốc khởi tạo. |
| AT10 | F2 đầu kỳ 2.000.000 đ, thu thêm 500.000 đ, chi 300.000 đ. Nhập đủ số dư thực tế tổng 2.100.000 đ. | Thu trừ chi là +200.000 đ, E5 là 2.200.000 đ và J8 là +100.000 đ. Nếu thiếu F2 hoặc thiếu số thực tế, báo thiếu dữ liệu đối soát. |
| AT11 | Kỳ cũ còn theo bảng 2.200.000 đ, thực tế 2.100.000 đ, còn nợ 500.000 đ và tiết kiệm 3.000.000 đ. Bấm chuyển kỳ, nhập F2 mới 2.100.000 đ rồi chi 100.000 đ. | G5 và G25 ban đầu bằng 0, E5 mới từ 2.100.000 đ còn 2.000.000 đ sau chi. Kỳ cũ vẫn lệch +100.000 đ, kỳ mới chờ đối soát. Nợ và tiết kiệm giữ nguyên. |
| AT12 | Trên máy tính, nhập ba khoản chi cùng ngày bằng bàn phím, sửa một số tiền rồi hủy lần sửa tiếp theo bằng Esc. Xem sổ có giao dịch hôm nay và hôm qua. | Ba dòng được lưu đúng một lần. Sau Enter ở cột Số tiền, con trỏ xuống ô Số tiền của dòng tiếp, giữ ngày và tài khoản. Dòng nhập của hôm nay nằm trước nhóm hôm qua. Thử thêm với cột Nội dung, khi lọc và khi qua dòng tổng ngày. Tổng chi phản ánh lần sửa đã lưu. Tiêu đề vẫn thấy khi cuộn sổ dài. |
| AT13 | Trên điện thoại 360 và 375 px, đổi kỳ, tìm và lọc giao dịch, mở các lối tắt từ trang sổ rồi nhập khoản chi bằng nút **+**. Thu nhỏ vùng hiển thị như khi bàn phím mở rồi cuộn tới nút **Lưu**. Giả lập lỗi lưu, thử lại rồi mở bảng nhập lần nữa. Nhập thử và vuốt xuống từ tiêu đề. | Nút **+** mở bảng toàn màn hình. Phần nhập cuộn riêng, ẩn thanh cuộn và nút **Lưu** cuộn cùng nội dung. Bảng giữ dữ liệu khi lưu lỗi và đóng khi lưu thành công. Tổng chi chỉ cộng mỗi khoản đúng một lần. Mở lại sau khi lưu giữ ngày và tài khoản, để trống nội dung và số tiền. Vuốt đủ xa đóng bảng và giữ bản nháp cho lần mở lại. |
| AT14 | Kiểm tra các độ rộng UI03 với nội dung dài, số tiền 1.234.567.890 đ và chênh lệch âm. Xem kỳ trước rồi quay lại kỳ hiện tại. | Số tiền đọc đủ, trang không tràn ngang, trạng thái có nhãn, tương phản đạt UI03. Xem báo cáo không tạo kỳ mới. |
| AT15 | Cùng ngày 18/12 chi 35.000 đ và 70.000 đ. Ngày 17/12 thu 2.000.000 đ và chi 485.000 đ. Sửa ngày khoản 70.000 đ sang 17/12 rồi hủy khoản đó. | Tổng chi 18/12 và 17/12 lần lượt là 105.000 đ và 485.000 đ, sau sửa là 35.000 đ và 555.000 đ, sau hủy là 35.000 đ và 485.000 đ. Thử cả hai kỳ cùng ngày, lọc chi và kiểm tra trên điện thoại. Tổng chi cả kỳ lần lượt là 590.000 đ, 590.000 đ và 520.000 đ, luôn nổi bật và giữ nguyên khi lọc. |
| AT16 | Xem trước kỳ đã đóng có tổng chi 3.000.000 đ, chênh lệch −50.000 đ, xăng 0 đ, điện 400.000 đ, nước trống, phát sinh 100.000 đ. Hủy rồi xác nhận lại khi đang lọc chi. | Hủy giữ nguyên sổ. Sau xác nhận chỉ còn một dòng bảy cột, tổng chi 3.000.000 đ, giữ dấu âm, phân biệt 0 và ô trống. Hết chi tiết kể cả khi tải lại, thống kê không cộng trùng. |
| AT17 | Thử xóa kỳ hiện tại, sửa dữ liệu từ tab khác sau khi xem trước, bấm lặp và giả lập lỗi giữa lúc xóa. | Chặn kỳ đang mở và bản xem trước cũ. Lỗi giữ nguyên dữ liệu. Gửi lặp chỉ xóa một lần. |
| AT18 | Xóa một kỳ nằm giữa lịch sử có chuyển tiền, gửi/rút tiết kiệm và trả nợ một phần. Kỳ kế tiếp có dòng cùng ngày chuyển kỳ. Sau đó xóa kỳ cũ nhất. | Dòng các kỳ còn chi tiết giữ nguyên. Số dư từng tài khoản, tiết kiệm, dư nợ, F2 và tổng ở các kỳ còn chi tiết khớp trước và sau mỗi lần xóa. |
| AT19 | Chọn xóa ví đã ngừng, số dư 0 đ có giao dịch đã hủy ở hai kỳ. Hủy xác nhận rồi thử xác nhận, gửi lặp và giả lập lỗi giữa chừng. Thử ví chưa từng giao dịch, ví đang dùng, còn tiền, còn giao dịch hợp lệ dù số dư bằng 0, có đối soát hoặc số dư chuyển tiếp. | Hộp xác nhận ghi rõ tên và số giao dịch. Chỉ ví đủ điều kiện và các dòng đã hủy đi kèm biến mất sau khi xác nhận thành công. Hủy, lỗi và bản xem trước cũ giữ dữ liệu. Số dư các ví khác không đổi. |
| AT20 | Trên trình duyệt tiếng Anh, nhập ngày có dấu gạch chéo, tám chữ số, chọn qua lịch và thử ngày không hợp lệ như 31/02/2027. Kiểm tra ngày trên sổ, biểu mẫu tài khoản, tiết kiệm, công nợ, dự tính chi và đối soát. Chạm biểu tượng lịch trên iPhone trong form giao dịch và dự tính. | Ô nhập và báo cáo hiển thị ngày dd/mm/yyyy. Chạm biểu tượng trên iPhone mở lịch hệ thống và đồng bộ ngày được chọn về ô Ngày. Ngày sai bị từ chối. Enter giữ ngày và cột theo AT12. Tải lại đọc đúng dữ liệu ngày ISO đang có và mới lưu. |
| AT21 | Trong kỳ mở ngày 29/12, nhập bù giao dịch 28/12 và ghi trước giao dịch 01/01. Kiểm tra tài khoản mở trước ngày nhập bù và tài khoản khai báo số dư ngày 29/12. Chuyển kỳ, xóa chi tiết kỳ cũ rồi kiểm tra các mốc số dư. | Giao dịch giữ kỳ đã chọn. Khoản nhập bù chỉ tác động số dư của tài khoản mà ngày theo dõi đã bắt đầu. Khoản tương lai vào tổng đã ghi của kỳ và tác động số dư từ ngày phát sinh. Xóa chi tiết giữ đúng tác động tại từng mốc. |
| AT22 | Tải Excel từ sổ kỳ mở, kỳ đã đóng, báo cáo Chi theo nhóm và Thống kê của kỳ chỉ còn tổng hợp. Thử khoản chi thuộc tháng trước nhưng được ghi trong kỳ, nhiều khoản cùng ngày, kỳ rỗng, lỗi tải rồi tải lại và yêu cầu khác nguồn. | Tệp chi tiết có một trang ba cột theo mẫu, ngày tăng dần và chỉ hiện ở dòng đầu của mỗi ngày. Tổng chi khớp với các khoản chi hợp lệ được xuất, kỳ rỗng có tổng 0. Kỳ chỉ còn tổng hợp giữ đủ bảy cột với số âm, 0 và ô trống. Yêu cầu khác nguồn bị chặn. |
| AT23 | Trên iPhone, mở app bằng API của sổ, thêm khoản chi và chọn “Lưu và nhập tiếp”. Kiểm tra tổng ngày và kỳ trên app và web. Sửa, hủy, thử gửi lại cùng yêu cầu và tải lại app sau khi ghi trên web. | Ngày hiển thị dd/mm/yyyy, số tiền có dấu ngăn cách. Ngày và tài khoản giữ nguyên khi nhập tiếp. Web và app đọc cùng giao dịch và số dư. Lưu lặp không ghi trùng, bản cũ bị chặn khi lưu sau thay đổi. API trả dữ liệu sổ chung theo Q10. |
| AT24 | Mở tên miền Production trong Safari trên iPhone, chọn Thêm vào màn hình chính rồi bật Mở dưới dạng ứng dụng web. Kiểm tra tên, biểu tượng và mở Sổ thu chi từ màn hình chính. Đối chiếu kỳ và số dư đang hiển thị với web. | Biểu tượng và tên Manage-money xuất hiện. Sổ mở ở chế độ độc lập và đọc sổ chung qua HTTPS. Tác vụ nhập liệu dùng cùng quy tắc và nguồn dữ liệu của web. |
| AT25 | Giả lập Vercel đổi mã triển khai khi đang xem một kỳ có bộ lọc chi. Bấm cập nhật khi có bản nháp, trong lúc đang lưu và sau khi lưu xong. Thử đóng thông báo rồi giả lập thêm một bản mới. | Thông báo chỉ hiện khi có mã khác. Chặn tải lại khi đang nhập hoặc lưu. Sau khi lưu, nút mở bản mới cùng địa chỉ, giữ kỳ, bộ lọc và khoản vừa lưu. Bản mới kế tiếp hiện thông báo dù đã đóng thông báo của bản trước. |
| AT26 | Trên máy tính, bấm ngôi sao cho một khoản chi cũ. Kiểm tra nền và độ đậm của chữ trên cả hai giao diện, mở dòng để bỏ dấu rồi lưu. Thêm một khoản chi có dấu trên điện thoại, giả lập lỗi lưu, thử lại rồi tải lại sổ. | Chỉ khoản chi có dấu mới có nền đỏ nhạt và chữ đen in đậm toàn dòng. Dấu còn sau tải lại, lưu lỗi giữ trạng thái đang nhập và khoản tiếp theo mặc định chưa đánh dấu. Bật hoặc bỏ dấu không đổi tổng chi hay số dư. Máy chủ từ chối đánh dấu giao dịch khác loại và yêu cầu sửa dựa trên phiên bản cũ. |
| AT27 | Trên điện thoại, mở lần lượt Tài khoản, Dự tính chi, Công nợ, Đối soát, Thống kê, Thêm và Sửa giao dịch. Từ Thêm mở Chuyển kỳ, quay lại rồi mở Tiết kiệm. Vuốt để đóng Thống kê. Từ Dự tính, mở xác nhận hủy, quay lại rồi xác nhận lần nữa. | Các hộp thoại sát đáy và rộng bằng màn hình, Sửa giao dịch phủ toàn màn hình. Đóng bảng con trả tiêu điểm về luồng vừa dùng. Quay lại ở hộp xác nhận giữ dữ liệu. Xác nhận hủy mới ghi thay đổi. |
| AT28 | Xem sổ có nhiều dự tính, gồm khoản tới ngày mai, đã chi một phần, đã chi đủ, tới hôm nay, tới ngày kia và chưa có ngày. Mở chuông trên máy tính và điện thoại, thử Esc, bấm ra ngoài, mở Dự tính chi, thay đổi dự tính và để trang mở qua nửa đêm giờ Việt Nam. | Chuông cạnh bộ chọn kỳ chỉ đếm khoản ngày mai còn tiền chưa chi. Hộp mở dưới chuông hiện tên, ngày, số tiền còn lại và nút Xem dự tính. Mở hộp giữ nguyên vị trí sổ. Số đếm và nội dung cập nhật khi lưu hoặc sang ngày mới. |
| AT29 | Tải **Xuất báo cáo tổng** trên máy tính, gồm kỳ có đủ Thu, Chi, Chuyển, kỳ rỗng hoặc chưa nhập F2 và kỳ đang lọc. Thử tải lại sau lỗi và kiểm tra điện thoại ở khung dọc và ngang. | Nút **Xuất báo cáo tổng** chỉ xuất hiện trên máy tính. Tệp có tên `thu-chi-YYYY-MM.xlsx`, đủ năm mục tổng quan, bảy cột giao dịch và tổng kết cuối. Giao dịch chuyển có nơi nhận và không cộng vào tổng thu chi. Dòng hủy và chi tiết Tiết kiệm đang khóa không xuất hiện. Tiêu đề in đậm, ngày có định dạng Excel và tiền hiển thị dạng `1.000.000 đ` ở các cài đặt dấu phân cách khác nhau của Excel. |
