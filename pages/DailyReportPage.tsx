import {
  Button,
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

function getMonthRange(): { start: string; end: string; today: string } {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, "0")
  const d = String(now.getDate()).padStart(2, "0")
  const lastDay = String(new Date(y, now.getMonth() + 1, 0).getDate()).padStart(2, "0")
  return {
    start: `${y}-${m}-01`,
    end: `${y}-${m}-${lastDay}`,
    today: `${y}-${m}-${d}`,
  }
}

export function DailyReportPage({ onBack, onAuthExpired }: DailyReportPageProps) {
  const range = getMonthRange()
  const [mode, setMode] = useState<"list" | "add">("list")

  // 查询条件与列表
  const [startDate, setStartDate] = useState<string>(range.start)
  const [endDate, setEndDate] = useState<string>(range.end)
  const [reports, setReports] = useState<WorkReportItem[]>([])
  const [loading, setLoading] = useState<boolean>(false)

  // 新增日报表单
  const [reportDate, setReportDate] = useState<string>(range.today)
  const [workContent, setWorkContent] = useState<string>("")
  const [planContent, setPlanContent] = useState<string>("")
  const [remark, setRemark] = useState<string>("")
  const [apiPath, setApiPath] = useState<string>("/work/oaWorkReport/add")
  const [submitting, setSubmitting] = useState<boolean>(false)

  const loadReports = async (silent = false) => {
    if (loading) return
    setLoading(true)
    try {
      const list = await fetchMyDailyReports({
        searchStartDate: startDate,
        searchEndDate: endDate,
      })
      setReports(list)
      if (!silent && list.length === 0) {
        await showAlert("提示", "该时间段暂无日报记录")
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
    setSubmitting(true)
    try {
      await addDailyReport({
        reportDate,
        workContent,
        planContent,
        remark,
        apiPath,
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

          <Section header={<Text>日报内容</Text>}>
            <TextField title="日报日期" value={reportDate} onChanged={setReportDate} />
            <TextField title="工作内容" value={workContent} onChanged={setWorkContent} />
            <TextField title="明日计划" value={planContent} onChanged={setPlanContent} />
            <TextField title="备注" value={remark} onChanged={setRemark} />
          </Section>

          <Section header={<Text>接口配置（可选）</Text>}>
            <TextField title="新增接口" value={apiPath} onChanged={setApiPath} />
          </Section>

          <Section>
            <Button
              title={submitting ? "提交中..." : "提交日报"}
              buttonStyle="borderedProminent"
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
          <Button
            title="新增日报"
            buttonStyle="borderedProminent"
            action={() => setMode("add")}
          />
        </Section>

        <Section header={<Text>查询条件</Text>}>
          <TextField title="开始日期" value={startDate} onChanged={setStartDate} />
          <TextField title="结束日期" value={endDate} onChanged={setEndDate} />
          <Button
            title={loading ? "查询中..." : "查询我的日报"}
            action={() => loadReports(false)}
          />
        </Section>

        <Section header={<Text>我的日报列表（{reports.length} 条）</Text>}>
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
