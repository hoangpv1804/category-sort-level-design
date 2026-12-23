# Đề xuất cải thiện UX/UI – Category Sort Level Design

**Website:** https://hoangpv1804.github.io/category-sort-level-design/  
**Loại sản phẩm:** Web-based Game Level Design Tool  
**Mục tiêu:** Nâng cấp trải nghiệm từ một công cụ có nhiều chức năng thành một Game Level Editor chuyên dụng, dễ học, thao tác nhanh, hạn chế lỗi dữ liệu và phù hợp sử dụng hằng ngày.

---

## 1. Định hướng thiết kế

### 1.1. Nguyên tắc cốt lõi

Ưu tiên thiết kế theo workflow của Level Designer, không tổ chức giao diện như một Admin Dashboard.

1. **Canvas-first:** Khu vực trực tiếp chỉnh sửa level phải là trung tâm thị giác và chiếm phần lớn không gian làm việc.
2. **Clear feedback:** Luôn thể hiện rõ đối tượng đang chọn, công cụ đang bật, trạng thái dữ liệu và kết quả thao tác.
3. **Progressive disclosure:** Chỉ hiển thị công cụ cần thiết theo ngữ cảnh; các thao tác ít dùng đưa vào menu phụ.
4. **Fast iteration:** Tối ưu các thao tác lặp lại như chọn, paint, stack, duplicate, undo/redo và playtest.
5. **Safe editing:** Ngăn thao tác phá hủy dữ liệu ngoài ý muốn; hỗ trợ autosave, validation và version recovery.
6. **Consistent interaction:** Cùng một loại thao tác phải có cách hoạt động, phản hồi và shortcut nhất quán.

### 1.2. Mục tiêu trải nghiệm

- Người mới có thể hiểu cách chỉnh sửa level mà không cần đọc tài liệu dài.
- Người đã quen có thể thao tác bằng chuột và keyboard với ít bước nhất.
- Người thiết kế luôn biết level đang ở trạng thái saved, unsaved hay sync error.
- Lỗi cấu trúc được phát hiện sớm, trước khi export hoặc đưa level vào Unity.
- Các chức năng nâng cao không làm giao diện chính trở nên quá tải.

---

## 2. Tổ chức lại Information Architecture

Đề xuất gom các chức năng thành bốn nhóm chính.

### 2.1. Level Workspace

Các chức năng phục vụ trực tiếp việc chỉnh sửa level:

- Level settings / parameters
- Cabinets
- Box Queue
- Slot Queue
- Paint / Stack / Inspect
- Undo / Redo
- Duplicate / Copy / Paste
- Clear / Reset

### 2.2. Content Library

Các dữ liệu dùng lại giữa nhiều level:

- Categories
- Category items / sprites
- Category presets
- Search và filter
- Batch edit category

### 2.3. Testing & Analysis

Các chức năng đánh giá level:

- Interactive Playtest
- Validation
- Balance analysis
- Level statistics
- Difficulty estimation
- Suggestions / warnings

### 2.4. Data & Collaboration

Các chức năng dữ liệu và cộng tác:

- Import / Export JSON
- Unity C# structure / compatibility
- Save status
- Cloud Sync
- Version History
- Restore version
- Collaboration / Agent Sync

**Yêu cầu:** Không nhất thiết phải tạo bốn trang riêng. Có thể dùng sidebar, tab hoặc các panel có thể thu gọn. Mục tiêu là giảm cảm giác có quá nhiều nhóm chức năng ngang hàng.

---

## 3. Bố cục màn hình đề xuất

### 3.1. Layout tổng thể

Ưu tiên bố cục ba vùng:

| Khu vực | Nội dung | Hành vi |
|---|---|---|
| Left panel | Level list, hierarchy hoặc content library | Có thể thu gọn; hỗ trợ search |
| Center workspace | Level canvas / visual editor | Khu vực lớn nhất; ưu tiên thao tác trực tiếp |
| Right inspector | Properties của đối tượng hoặc level | Thay đổi theo selection/context |

Phía trên là một **top toolbar** cố định gồm:

- Tên level và trạng thái save
- Undo / Redo
- Công cụ chỉnh sửa chính
- Playtest
- Validation status
- Import / Export
- Cloud Sync status

### 3.2. Canvas

Canvas cần là khu vực nổi bật nhất.

Đề xuất:

- Có nền và grid đủ tương phản để phân biệt vùng làm việc.
- Phân biệt rõ object selected, hovered, locked và invalid.
- Có zoom in/out, fit to view và reset view.
- Có trạng thái empty state khi chưa có level hoặc chưa có object.
- Hiển thị feedback ngay tại vị trí thao tác.
- Không để panel hoặc popup che khu vực người dùng đang chỉnh sửa.
- Giữ selection khi người dùng mở panel thuộc tính, trừ khi có thao tác thay đổi selection rõ ràng.

### 3.3. Responsive

Đây là desktop-first tool. Không cần ép toàn bộ chức năng vào mobile.

- Desktop: hiển thị đầy đủ ba vùng.
- Laptop: cho phép thu gọn left panel và right inspector.
- Tablet: chuyển inspector thành drawer hoặc overlay.
- Mobile: chỉ cần hỗ trợ xem dữ liệu hoặc thao tác cơ bản; không ưu tiên full editing.

---

## 4. Cải thiện Interaction Design

### 4.1. Tool selector

Các chế độ Paint, Stack và Inspect cần được thể hiện như một nhóm công cụ rõ ràng.

Mỗi tool cần có:

- Icon dễ hiểu.
- Tên tool hoặc tooltip.
- Trạng thái active rõ ràng.
- Shortcut hiển thị trong tooltip.
- Cursor phù hợp với hành động.
- Feedback khi thao tác thành công hoặc không thể thực hiện.

Không nên chỉ dựa vào màu sắc để thể hiện tool đang active; cần thêm highlight, border hoặc indicator.

### 4.2. Selection Feedback

Khi chọn Cabinet, Slot, Category hoặc object:

- Highlight object đang chọn.
- Hiển thị tên và loại object.
- Hiển thị các thuộc tính quan trọng trong Inspector.
- Phân biệt selected với hovered.
- Nếu object không thể chỉnh sửa, hiển thị lý do.
- Nếu có nhiều object được chọn, hiển thị số lượng selection và các thuộc tính có thể chỉnh sửa chung.

### 4.3. Contextual Toolbar

Toolbar nên thay đổi theo đối tượng hoặc ngữ cảnh đang chọn.

Ví dụ:

- Cabinet selected: Edit, Duplicate, Delete, Move.
- Slot selected: Edit, Duplicate, Clear, Inspect.
- Category selected: Edit, Replace, Batch Apply.
- Multiple objects selected: Duplicate, Delete, Batch Edit.

Không hiển thị các hành động không liên quan đến selection hiện tại.

### 4.4. Tooltip và hướng dẫn thao tác

Bổ sung tooltip cho:

- Icon-only buttons.
- Paint / Stack / Inspect.
- Right-click, Drag và các thao tác hover.
- Auto-Fill, Shuffle, Clear.
- Import / Export.
- Validation indicators.

Tooltip nên ngắn gọn, mô tả hành động và shortcut nếu có. Với thao tác phức tạp, có thể dùng first-time hint hoặc help popover.

### 4.5. Keyboard shortcuts

Đề xuất shortcut mặc định:

| Shortcut | Hành động |
|---|---|
| Ctrl/Cmd + Z | Undo |
| Ctrl/Cmd + Shift + Z | Redo |
| Ctrl/Cmd + S | Save |
| Ctrl/Cmd + C | Copy |
| Ctrl/Cmd + V | Paste |
| Ctrl/Cmd + D | Duplicate |
| Delete / Backspace | Delete selection |
| Esc | Cancel / deselect / close current interaction |
| 1 / 2 / 3 | Chọn tool, nếu phù hợp với tool mapping |
| Space + Drag | Pan canvas, nếu phù hợp với interaction hiện tại |

Shortcut phải được kiểm tra để không xung đột với browser hoặc shortcut hiện có. Cần có trang hoặc popover hiển thị danh sách shortcuts.

---

## 5. Error Prevention và Data Safety

### 5.1. Save state rõ ràng

Cần phân biệt tối thiểu các trạng thái:

- **Saved:** Dữ liệu đã được lưu.
- **Unsaved changes:** Có thay đổi chưa lưu.
- **Saving:** Đang lưu.
- **Syncing:** Đang đồng bộ cloud.
- **Sync error:** Đồng bộ thất bại.
- **Conflict:** Dữ liệu local và cloud có thay đổi xung đột.

Không chỉ dùng màu sắc; cần có text hoặc icon kèm tooltip.

### 5.2. Autosave

- Autosave sau một khoảng debounce hợp lý khi người dùng ngừng thao tác.
- Không autosave liên tục sau từng thay đổi nhỏ nếu gây tải hoặc tạo quá nhiều version.
- Có timestamp của lần lưu gần nhất.
- Nếu save thất bại, giữ nguyên dữ liệu local và hiển thị hành động retry.
- Khi rời trang, cảnh báo nếu còn thay đổi chưa được lưu.

### 5.3. Confirmation cho thao tác phá hủy dữ liệu

Cần xác nhận với các thao tác:

- Delete Level.
- Clear Level.
- Delete Cabinet / nhóm Slot.
- Xóa Category đang được sử dụng.
- Reset hoặc overwrite dữ liệu khi import.

Dialog cần nêu rõ đối tượng và phạm vi bị ảnh hưởng. Không dùng confirmation cho mọi thao tác nhỏ vì sẽ làm chậm workflow.

### 5.4. Undo / Redo

- Undo/Redo phải áp dụng nhất quán cho các thao tác chỉnh sửa dữ liệu.
- Hiển thị trạng thái enabled/disabled.
- Tooltip có thể hiển thị hành động sắp undo/redo.
- Không để thao tác undo làm mất dữ liệu đã được lưu hoặc tạo ra trạng thái không nhất quán.
- Cân nhắc giới hạn history phù hợp với bộ nhớ và quy mô level.

### 5.5. Version History

Đề xuất panel Version History:

- Thời gian lưu.
- Người lưu.
- Mô tả hoặc loại thay đổi nếu có.
- Preview hoặc metadata của version.
- Restore / Apply version.
- Confirmation trước khi khôi phục.
- Thông báo rõ version hiện tại có bị ghi đè hay được tạo thành version mới.

---

## 6. Validation & Balance

Nên phát triển Validation từ một trạng thái tổng quát thành hệ thống phân loại lỗi.

| Mức độ | Ý nghĩa | Ví dụ |
|---|---|---|
| Error | Level không hợp lệ hoặc không thể sử dụng | JSON sai cấu trúc, thiếu dữ liệu bắt buộc |
| Warning | Có rủi ro về gameplay hoặc cấu hình | Có thể không giải được, phân bố bất thường |
| Suggestion | Gợi ý cải thiện | Phân bố item chưa cân bằng |
| Info | Thông tin tham khảo | Tổng item, số cabinet, số slot |

### 6.1. Validation panel

Mỗi issue nên có:

- Severity icon và label.
- Mô tả ngắn.
- Object hoặc vị trí liên quan.
- Action để điều hướng tới object.
- Gợi ý cách khắc phục nếu có.

### 6.2. Balance panel

Hiển thị các chỉ số quan trọng:

- Total items.
- Category distribution.
- Cabinet distribution.
- Box Queue / Slot Queue statistics.
- Các chỉ số gameplay hiện có trong hệ thống.

Chỉ hiển thị những chỉ số thực sự có thể tính chính xác từ dữ liệu. Không tạo ra metric hoặc kết luận difficulty nếu chưa có thuật toán đáng tin cậy.

### 6.3. Playtest integration

- Có thể mở Playtest trực tiếp từ workspace.
- Hiển thị rõ đang test version nào.
- Nếu level thay đổi trong lúc playtest, thông báo rằng kết quả đang thuộc version trước hay version mới.
- Có thể quay lại editor mà không mất trạng thái chỉnh sửa.
- Kết quả test cần liên kết với level/version tương ứng.

---

## 7. Productivity Improvements

Ưu tiên các tính năng giảm thao tác lặp lại.

### 7.1. Batch Editing

- Multi-select nhiều object.
- Batch delete.
- Batch duplicate.
- Batch change category hoặc property nếu hợp lệ.
- Hiển thị số lượng object đang chọn.

### 7.2. Copy / Paste / Duplicate

- Duplicate object hoặc group.
- Copy/paste giữa các vùng hợp lệ.
- Preview vị trí trước khi đặt nếu thao tác cần vị trí.
- Tránh tạo object chồng lấn ngoài ý muốn.
- Cung cấp feedback nếu paste không hợp lệ.

### 7.3. Search và Recent Levels

- Search level theo tên hoặc ID.
- Filter theo trạng thái validation hoặc các metadata hiện có.
- Recent Levels.
- Favorite / pin level nếu phù hợp.
- Hiển thị trạng thái save hoặc validation trong danh sách.

### 7.4. Quick Actions

Đưa các thao tác thường dùng vào vị trí dễ truy cập:

- Duplicate.
- Auto-Fill.
- Shuffle.
- Clear.
- Validate.
- Playtest.

Các thao tác ít dùng hoặc nguy hiểm nên nằm trong menu More Actions.

---

## 8. Visual UI Design

Do chưa có đủ screenshot để audit trực tiếp từng thành phần, các đề xuất dưới đây là design direction, không phải kết luận rằng giao diện hiện tại đang mắc tất cả các lỗi này.

### 8.1. Visual Hierarchy

- Canvas là vùng nổi bật nhất.
- Primary actions có độ tương phản cao hơn secondary actions.
- Danger actions dùng màu cảnh báo nhưng không lạm dụng.
- Panel title, section title và field label cần có cấp bậc rõ ràng.
- Tránh dùng quá nhiều màu accent cùng lúc.

### 8.2. Typography

- Dùng tối đa 2 font family.
- Phân cấp rõ heading, label, body và helper text.
- Text trong toolbar và inspector cần đủ dễ đọc.
- Không dùng font size quá nhỏ cho các thông tin quan trọng.
- Dùng tabular numbers cho các chỉ số và số lượng nếu phù hợp.

### 8.3. Spacing và Component Consistency

- Chuẩn hóa spacing scale.
- Chuẩn hóa chiều cao button và input.
- Icon cùng nhóm cần cùng kích thước và style.
- Border radius và border color nhất quán.
- Các panel có cùng quy tắc padding.
- Hover, active, disabled và focus state cần nhất quán.

### 8.4. Dark Theme

Nếu dùng dark theme:

- Canvas và panel phải có độ tương phản đủ để phân biệt.
- Không dùng màu xám quá gần nhau cho text quan trọng.
- Màu category trong game cần giữ đúng màu thực tế, không bị theme làm sai lệch.
- Selected state không được che mất màu gốc của object.
- Error / Warning / Success cần có màu và icon riêng.

---

## 9. Ưu tiên triển khai

### P0 – Critical UX

Nên triển khai trước vì ảnh hưởng trực tiếp đến độ an toàn và khả năng sử dụng.

1. Save / Cloud Sync status rõ ràng.
2. Selection Feedback.
3. Active tool state và feedback.
4. Validation phân cấp Error / Warning / Suggestion / Info.
5. Confirmation cho thao tác phá hủy dữ liệu.
6. Undo / Redo nhất quán.

### P1 – Workflow Efficiency

1. Keyboard shortcuts.
2. Contextual Toolbar.
3. Search và Recent Levels.
4. Multi-select và Batch Editing.
5. Copy / Paste / Duplicate.
6. Quick Actions.

### P2 – Advanced Tooling

1. Version History và Restore.
2. Collaborative Editing.
3. AI Agent Integration.
4. Difficulty Estimation.
5. Advanced Balance Analytics.

---

## 10. Acceptance Criteria

Các cải tiến chỉ được xem là hoàn thành khi đáp ứng các tiêu chí sau:

### UX

- Người dùng nhận biết được tool đang active.
- Người dùng nhận biết được object đang selected.
- Mỗi thao tác quan trọng có feedback rõ ràng.
- Các chức năng có liên quan được nhóm theo workflow.
- Không cần mở nhiều panel không liên quan để hoàn thành thao tác phổ biến.

### Data Safety

- Không mất dữ liệu khi save hoặc sync thất bại.
- Có cảnh báo khi rời trang với thay đổi chưa lưu.
- Thao tác xóa hoặc reset quan trọng có confirmation.
- Undo/Redo hoạt động đúng với các thao tác được hỗ trợ.
- Validation không tự sửa dữ liệu nếu chưa có sự xác nhận của người dùng.

### Performance

- Không làm giảm đáng kể tốc độ thao tác canvas.
- Không gây lag rõ rệt khi cập nhật selection hoặc inspector.
- Autosave không làm gián đoạn thao tác.
- Các panel phụ không render hoặc cập nhật không cần thiết khi không mở, nếu kiến trúc hiện tại cho phép.

### Compatibility

- Không thay đổi schema JSON hiện tại nếu không có yêu cầu migration rõ ràng.
- Không làm hỏng quy trình Import / Export.
- Không làm thay đổi gameplay data khi chỉ chỉnh sửa UI.
- Giữ tương thích với workflow Unity hiện tại.
- Giữ nguyên các chức năng đang hoạt động nếu không được yêu cầu thay đổi.

---

## 11. Yêu cầu triển khai cho Developer / Antigravity

1. Audit code và UI hiện tại trước khi chỉnh sửa.
2. Không tự ý viết lại toàn bộ ứng dụng hoặc thay đổi kiến trúc backend.
3. Giữ nguyên data model, JSON schema, API và Cloud Sync flow hiện tại, trừ khi có lý do kỹ thuật được xác nhận.
4. Triển khai theo từng nhóm P0 → P1 → P2.
5. Ưu tiên tái sử dụng component hiện có; tạo design tokens cho spacing, typography, colors và component states.
6. Trước khi thay đổi interaction, kiểm tra các mouse event và keyboard shortcut hiện có để tránh regression.
7. Sau mỗi nhóm thay đổi, test các luồng:
   - Open level.
   - Edit object.
   - Undo / Redo.
   - Save / Reload.
   - Import / Export JSON.
   - Validation.
   - Playtest.
   - Cloud Sync.
8. Không xóa hoặc thay thế chức năng hiện tại chỉ vì muốn giao diện đơn giản hơn. Hãy tổ chức lại hoặc progressive-disclose trước.
9. Báo cáo rõ file/component đã thay đổi, hành vi mới, test đã chạy và vấn đề còn tồn tại.

---

## 12. Kết luận

Category Sort Level Design đã có nền tảng chức năng phù hợp với một level editor chuyên biệt. Hướng cải thiện quan trọng nhất không phải là bổ sung thật nhiều tính năng mới, mà là làm cho các chức năng hiện có dễ khám phá, dễ kiểm soát và nhanh hơn khi sử dụng thường xuyên.

**Thứ tự ưu tiên đề xuất:**

1. Làm rõ trạng thái và phản hồi tương tác.
2. Tối ưu bố cục theo workflow Level Designer.
3. Bổ sung cơ chế bảo vệ dữ liệu và validation.
4. Tăng tốc các thao tác lặp lại.
5. Mở rộng collaboration và automation sau khi UX cốt lõi ổn định.

**Design principle cuối cùng:** The editor should stay out of the designer's way. Người thiết kế nên tập trung vào việc tạo level, không phải tìm cách sử dụng công cụ.
