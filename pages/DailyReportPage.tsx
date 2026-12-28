import {
  Button,
  DatePicker,
  HStack,
  Image,
  List,
  NavigationLink,
  Picker,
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
import { sendLocalNotification, showAlert, stripHtml } from "../utils/feedback"

interface DailyReportPageProps {
  onAuthExpired: () => void
}

const PAGE_SIZE = 10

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

function DailyReportDetailPage({ item }: { item: WorkReportItem }) {
  const dateText = String(item.reportDate || item.createTime || "-")
  const authorText = String(item.reportUserName || "-")
  const contentText = stripHtml(
    item.workContent || item.todayWork || item.content || ""
  )
  const planText = stripHtml(item.planContent || item.tomorrowPlan || "")
  const remarkText = stripHtml(item.remark || "")

  return (
    <List navigationTitle="日报详情">
      <Section header={<Text>基本信息</Text>}>
        <HStack>
          <Text>日报日期</Text>
          <Spacer />
          <Text foregroundStyle="secondary">{dateText}</Text>
        </HStack>
        <HStack>
          <Text>提交人</Text>
          <Spacer />
          <Text foregroundStyle="secondary">{authorText}</Text>
        </HStack>
      </Section>

      <Section header={<Text>工作内容</Text>}>
        <Text>{contentText || "无正文内容"}</Text>
      </Section>

      {planText ? (
        <Section header={<Text>明日计划</Text>}>
          <Text>{planText}</Text>
        </Section>
      ) : null}

      {remarkText ? (
        <Section header={<Text>备注</Text>}>
          <Text>{remarkText}</Text>
        </Section>
      ) : null}
    </List>
  )
}

function DailyReportAddPage({
  onAdded,
  onAuthExpired,
}: {
  onAdded: () => void
  onAuthExpired: () => void
}) {
  const [reportTs, setReportTs] = useState<number>(Date.now())
  const [workContent, setWorkContent] = useState<string>("")
  const [planContent, setPlanContent] = useState<string>("")
  const [remark, setRemark] = useState<string>("")
  const [submitting, setSubmitting] = useState<boolean>(false)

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
      onAdded()
      await sendLocalNotification("工作日报提交成功", `日期：${reportDate}`)
      await showAlert("提交成功", `已提交 ${reportDate} 的工作日报，可点击左上角返回列表`)
      setWorkContent("")
      setPlanContent("")
      setRemark("")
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

  return (
    <List navigationTitle="新增工作日报">
      <Section header={<Text>日期</Text>}>
        <DatePicker
          title="日报日期"
          value={reportTs}
          onChanged={setReportTs}
          displayedComponents={["date"]}
        />
      </Section>

      <Section header={<Text>工作内容</Text>}>
        <VStack alignment="leading" frame={{ minHeight: 90, alignment: "topLeading" }}>
          <TextField
            title="请输入今日工作内容"
            value={workContent}
            onChanged={setWorkContent}
            axis="vertical"
            multilineTextAlignment="leading"
            frame={{ minHeight: 90, alignment: "topLeading" }}
          />
        </VStack>
      </Section>

      <Section header={<Text>明日计划</Text>}>
        <VStack alignment="leading" frame={{ minHeight: 90, alignment: "topLeading" }}>
          <TextField
            title="请输入明日工作计划"
            value={planContent}
            onChanged={setPlanContent}
            axis="vertical"
            multilineTextAlignment="leading"
            frame={{ minHeight: 90, alignment: "topLeading" }}
          />
        </VStack>
      </Section>

      <Section header={<Text>备注（可选）</Text>}>
        <TextField
          title="备注"
          value={remark}
          onChanged={setRemark}
        />
      </Section>

      <Section>
        <HStack>
          <Spacer />
          <Button
            title={submitting ? "提交中..." : "提交日报"}
            action={handleSubmit}
          />
          <Spacer />
        </HStack>
      </Section>
    </List>
  )
}

export function DailyReportPage({ onAuthExpired }: DailyReportPageProps) {
  const range = getMonthRange()
  const [scope, setScope] = useState<"mine" | "all">("mine")
  const [reports, setReports] = useState<WorkReportItem[]>([])
  const [pageNo, setPageNo] = useState<number>(1)
  const [hasMore, setHasMore] = useState<boolean>(false)
  const [loading, setLoading] = useState<boolean>(false)
  const [loadingMore, setLoadingMore] = useState<boolean>(false)

  const loadPage = async (
    targetPage: number,
    silent = false,
    targetScope: "mine" | "all" = scope
  ) => {
    const isRefresh = targetPage === 1
    if (isRefresh && loading) return
    if (!isRefresh && loadingMore) return

    if (isRefresh) {
      setLoading(true)
    } else {
      setLoadingMore(true)
    }

    try {
      const res = await fetchMyDailyReports({
        searchStartDate: range.start,
        searchEndDate: range.end,
        pageNo: targetPage,
        pageSize: PAGE_SIZE,
        onlyMine: targetScope === "mine",
      })
      setPageNo(targetPage)
      setHasMore(res.hasMore)
      if (isRefresh) {
        setReports(res.records)
        if (!silent && res.records.length === 0) {
          await showAlert("提示", "本月暂无日报记录")
        }
      } else {
        setReports((prev) => [...prev, ...res.records])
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
      if (isRefresh) {
        setLoading(false)
      } else {
        setLoadingMore(false)
      }
    }
  }

  useEffect(() => {
    loadPage(1, true, scope)
  }, [scope])

  const handleScopeChange = (val: string) => {
    const nextScope = val === "all" ? "all" : "mine"
    if (nextScope === scope) return
    setReports([])
    setHasMore(false)
    setPageNo(1)
    setScope(nextScope)
  }

  return (
    <List
      navigationTitle="工作日报"
      refreshable={async () => {
        await loadPage(1, true, scope)
      }}
      toolbar={{
        topBarTrailing: [
          <NavigationLink
            key="add-report"
            destination={
              <DailyReportAddPage
                onAdded={() => loadPage(1, true, scope)}
                onAuthExpired={onAuthExpired}
              />
            }
          >
            <Image systemName="plus" />
          </NavigationLink>,
        ],
      }}
    >
      <Section>
        <Picker
          title="日报范围"
          value={scope}
          onChanged={handleScopeChange}
          pickerStyle="segmented"
        >
          <Text tag="mine">我的日报</Text>
          <Text tag="all">全部日报</Text>
        </Picker>
      </Section>

      <Section>
        {reports.length === 0 ? (
          <HStack padding={{ vertical: 24 }}>
            <Spacer />
            <VStack alignment="center" spacing={8}>
              <Image
                systemName={loading ? "arrow.clockwise" : "doc.text"}
                font="title2"
                foregroundStyle="secondary"
              />
              <Text font="subheadline" foregroundStyle="secondary">
                {loading ? "正在加载日报..." : "暂无日报记录，下拉可刷新"}
              </Text>
            </VStack>
            <Spacer />
          </HStack>
        ) : (
          reports.map((item, idx) => {
            const dateText = String(item.reportDate || item.createTime || `日报 #${idx + 1}`)
            const authorText = String(item.reportUserName || "")
            const contentText = stripHtml(
              item.workContent || item.todayWork || item.content || ""
            )
            return (
              <NavigationLink
                key={String(item.id || idx)}
                destination={<DailyReportDetailPage item={item} />}
              >
                <VStack alignment="leading" spacing={8} padding={{ vertical: 6 }}>
                  <HStack spacing={6}>
                    <Image
                      systemName="calendar"
                      font="caption"
                      foregroundStyle="blue"
                    />
                    <Text font="subheadline" bold>
                      {dateText}
                    </Text>
                    <Spacer />
                    {authorText ? (
                      <HStack spacing={4}>
                        <Image
                          systemName="person.circle"
                          font="caption"
                          foregroundStyle="secondary"
                        />
                        <Text font="caption" foregroundStyle="secondary">
                          {authorText}
                        </Text>
                      </HStack>
                    ) : null}
                  </HStack>
                  <Text
                    font="body"
                    lineLimit={3}
                    foregroundStyle="primary"
                  >
                    {contentText || "无正文内容"}
                  </Text>
                </VStack>
              </NavigationLink>
            )
          })
        )}
      </Section>

      {reports.length > 0 ? (
        <Section>
          {hasMore ? (
            <HStack>
              <Spacer />
              <Button
                title={loadingMore ? "加载中..." : "加载更多"}
                action={() => loadPage(pageNo + 1, false)}
              />
              <Spacer />
            </HStack>
          ) : (
            <HStack>
              <Spacer />
              <Text foregroundStyle="secondary">没有更多了</Text>
              <Spacer />
            </HStack>
          )}
        </Section>
      ) : null}
    </List>
  )
}
