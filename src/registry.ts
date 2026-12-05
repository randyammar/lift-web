// Registers every ported LIFT view (shell/viewRegistry) and shell tool icon (shell/shellIcons).
// Each feature module calls defineViews / defineShellIcons when imported.
import "./shell/tools/chartIcons";
import "./shell/tools/ShellTools";
import "./features/shellTools/views";
import "./features/gis/views";
import "./features/overview/views";
import "./features/valiant/views";
import "./features/espMonitoring/views";
import "./features/espOptimization/views";
import "./features/srpMonitoring/views";
import "./features/pcp/views";
import "./features/recordEvents/views";
import "./features/knowledge/views";
import "./features/wellTest/views";
import "./features/liftReports/views";
import "./features/pumpControl/views";
import "./features/diagnostics/views";
