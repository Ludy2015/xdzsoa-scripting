import {
  Button,
  DatePicker,
  HStack,
  List,
  NavigationStack,
  Section,
  Spacer,
  Text,
  TextField,
  VStack,
  useEffect,
  useState,
} from "scripting"
import {
  AuthExpiredError,
  WorkReportItem,
  addDailyReport,
  fetchMyDailyReports,
} from "../services/api"
import { sendLocalNotification, showAlert } from "../utils/feedback"

interface DailyReportPageProps {
  onBack: () => void
  onAuthExpired: () => void
}

function formatDateYmd(ts: number): string {
  const dt = new Date(ts)
  const y = dt.getFullYear()
  const m = String(dt.getMonth() + 1).padStart(2, "0")
  const d = String(dt.getDate()).padStart(2, "0")
  return `${y}-${m}-${d}`
}

function getMonthRange(): { start: string; end: string } {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, "0")
  const lastDay = String(new Date(y, now.getMonth() + 1, 0).getDate()).padStart(2, "0")
  return {
    start: `${y}-${m}-01`,
    end: `${y}-${m}-${lastDay}`,
  }
}

export function DailyReportPage({ onBack, onAuthExpired }: DailyReportPageProps) {
  const range = getMonthRange()
  const [mode, setMode] = useState<"list" | "add">("list")

  const [reports, setReports] = useState<WorkReportItem[]>([])
  const [loading, setLoading] = useState<boolean>(false)

  // 新增日报表单
  const [reportTs, setReportTs] = useState<number>(Date.now())
  const [workContent, setWorkContent] = useState<string>("")
  const [planContent, setPlanContent] = useState<string>("")
  const [remark, setRemark] = useState<string>("")
  const [submitting, setSubmitting] = useState<boolean>(false)

  const loadReports = async (silent = false) => {
    if (loading) return
    setLoading(true)
    try {
      const list = await fetchMyDailyReports({
        searchStartDate: range.start,
        searchEndDate: range.end,
      })
      setReports(list)
      if (!silent && list.length === 0) {
        await showAlert("提示", "本月暂无日报记录")
      }
    } catch (err) {
      if (err instanceof AuthExpiredError) {
        await showAlert("登录过期", err.message)
        onAuthExpired()
        return
      }
      if (!silent) {
        await showAlert("查询失败", err instanceof Error ? err.message : String(err))
      }
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadReports(true)
  }, [])

  const handleSubmit = async () => {
    if (!workContent.trim()) {
      await showAlert("提示", "请填写工作内容")
      return
    }
    if (submitting) return
    const reportDate = formatDateYmd(reportTs)
    setSubmitting(true)
    try {
      await addDailyReport({
        reportDate,
        workContent,
        planContent,
        remark,
      })
      await sendLocalNotification("工作日报提交成功", `日期：${reportDate}`)
      await showAlert("提交成功", `已提交 ${reportDate} 的工作日报`)
      setWorkContent("")
      setPlanContent("")
      setRemark("")
      setMode("list")
      loadReports(true)
    } catch (err) {
      if (err instanceof AuthExpiredError) {
        await showAlert("登录过期", err.message)
        onAuthExpired()
        return
      }
      await showAlert("提交失败", err instanceof Error ? err.message : String(err))
    } finally {
      setSubmitting(false)
    }
  }

  if (mode === "add") {
    return (
      <NavigationStack>
        <List navigationTitle="新增工作日报">
          <Section>
            <Button title="返回日报列表" action={() => setMode("list")} />
          </Section>

          <Section header={<Text>日期</Text>}>
            <DatePicker
              title="日报日期"
              value={reportTs}
              onChanged={setReportTs}
              displayedComponents={["date"]}
            />
          </Section>

          <Section header={<Text>工作内容</Text>}>
            <TextField
              title="请输入今日工作内容"
              value={workContent}
              onChanged={setWorkContent}
              axis="vertical"
              frame={{ minHeight: 90 }}
            />
          </Section>

          <Section header={<Text>明日计划</Text>}>
            <TextField
              title="请输入明日工作计划"
              value={planContent}
              onChanged={setPlanContent}
              axis="vertical"
              frame={{ minHeight: 90 }}
            />
          </Section>

          <Section header={<Text>备注（可选）</Text>}>
            <TextField
              title="备注"
              value={remark}
              onChanged={setRemark}
            />
          </Section>

          <Section>
            <Button
              title={submitting ? "提交中..." : "提交日报"}
              action={handleSubmit}
            />
          </Section>
        </List>
      </NavigationStack>
    )
  }

  return (
    <NavigationStack>
      <List navigationTitle="工作日报">
        <Section>
          <Button title="返回主页" action={onBack} />
          <Button title="新增日报" action={() => setMode("add")} />
          <Button
            title={loading ? "刷新中..." : "刷新日报"}
            action={() => loadReports(false)}
          />
        </Section>

        <Section header={<Text>本月我的日报（{reports.length} 条）</Text>}>
          {reports.length === 0 ? (
            <Text foregroundStyle="secondary">暂无日报数据</Text>
          ) : (
            reports.map((item, idx) => {
              const dateText = String(item.reportDate || item.createTime || `日报 #${idx + 1}`)
              const contentText = String(
                item.workContent || item.todayWork || item.content || "无正文内容"
              )
              const planText = String(item.planContent || item.tomorrowPlan || "")
              return (
                <VStack key={String(item.id || idx)} alignment="leading" spacing={6}>
                  <HStack>
                    <Text bold>{dateText}</Text>
                    <Spacer />
                    <Text font="caption" foregroundStyle="secondary">
                      {String(item.reportUserName || "")}
                    </Text>
                  </HStack>
                  <Text font="subheadline">{contentText}</Text>
                  {planText ? (
                    <Text font="caption" foregroundStyle="secondary">
                      计划：{planText}
                    </Text>
                  ) : null}
                </VStack>
              )
            })
          )}
        </Section>
      </List>
    </NavigationStack>
  )
}
