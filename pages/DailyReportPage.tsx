import {
  Button,
  DatePicker,
  HStack,
  Image,
  List,
  Navigation,
  NavigationLink,
  Picker,
  ScrollView,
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
  ProjectDetailRow,
  ProjectItem,
  WorkReportItem,
  addDailyReport,
  fetchMyDailyReports,
  fetchProjectSelectList,
  getUserInfo,
  resolveCurrentUserDept,
} from "../services/api"
import { sendLocalNotification, showAlert, stripHtml, toSummaryText } from "../utils/feedback"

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

function createEmptyProjectRow(): ProjectDetailRow {
  return {
    rowId: "row-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 6),
    projectId: "",
    projectName: "",
    workHours: "7.9",
  }
}

function parseProjectDetails(raw: unknown): Array<{ projectName?: string; workHours?: number }> {
  if (!raw) return []
  if (Array.isArray(raw)) return raw
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw)
      return Array.isArray(parsed) ? parsed : []
    } catch {
      return []
    }
  }
  return []
}

function DailyReportDetailPage({ item }: { item: WorkReportItem }) {
  const dateText = String(item.reportDate || item.createTime || "-")
  const authorText = String(item.reportUserName || "-")
  const deptText = String(item.reportDeptName || "")
  const totalHours = item.workHours != null ? String(item.workHours) : ""
  const projectList = parseProjectDetails(item.projectHoursDetail)
  const contentText = stripHtml(
    item.workContent || item.todayWork || item.content || ""
  )
  const planText = stripHtml(item.planContent || item.tomorrowPlan || "")
  const remarkText = stripHtml(item.remark || "")

  return (
    <List tint="systemBlue" navigationTitle="日报详情" navigationBarTitleDisplayMode="inline">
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
        {deptText ? (
          <HStack>
            <Text>部门</Text>
            <Spacer />
            <Text foregroundStyle="secondary">{deptText}</Text>
          </HStack>
        ) : null}
        {totalHours ? (
          <HStack>
            <Text>总工时</Text>
            <Spacer />
            <Text foregroundStyle="systemBlue">{totalHours} 小时</Text>
          </HStack>
        ) : null}
      </Section>

      {projectList.length > 0 ? (
        <Section header={<Text>项目明细</Text>}>
          {projectList.map((p, idx) => (
            <HStack key={String(idx)}>
              <Text font="subheadline">{String(p.projectName || "未知项目")}</Text>
              <Spacer />
              <Text font="subheadline" foregroundStyle="secondary">
                {p.workHours != null ? `${p.workHours} 小时` : "-"}
              </Text>
            </HStack>
          ))}
        </Section>
      ) : null}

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

function ProjectSelectPage({
  onSelect,
  onAuthExpired,
}: {
  onSelect: (project: ProjectItem) => void
  onAuthExpired: () => void
}) {
  const [keyword, setKeyword] = useState<string>("")
  const [projects, setProjects] = useState<ProjectItem[]>([])
  const [pageNo, setPageNo] = useState<number>(1)
  const [hasMore, setHasMore] = useState<boolean>(false)
  const [loading, setLoading] = useState<boolean>(false)
  const [loadingMore, setLoadingMore] = useState<boolean>(false)

  const dismiss =
    typeof (Navigation as unknown as { useDismiss?: () => () => void }).useDismiss === "function"
      ? (Navigation as unknown as { useDismiss: () => () => void }).useDismiss()
      : null

  const loadProjects = async (targetPage: number, searchText = keyword) => {
    const isRefresh = targetPage === 1
    if (isRefresh && loading) return
    if (!isRefresh && loadingMore) return

    if (isRefresh) setLoading(true)
    else setLoadingMore(true)

    try {
      const res = await fetchProjectSelectList({
        name: searchText,
        pageNo: targetPage,
        pageSize: PAGE_SIZE,
      })
      setPageNo(targetPage)
      setHasMore(res.hasMore)
      if (isRefresh) {
        setProjects(res.records)
      } else {
        setProjects((prev) => [...prev, ...res.records])
      }
    } catch (err) {
      if (err instanceof AuthExpiredError) {
        await showAlert("登录过期", err.message)
        onAuthExpired()
        return
      }
      await showAlert("查询项目失败", err instanceof Error ? err.message : String(err))
    } finally {
      if (isRefresh) setLoading(false)
      else setLoadingMore(false)
    }
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      loadProjects(1, keyword)
    }, 350)
    return () => clearTimeout(timer)
  }, [keyword])

  const handleChoose = async (project: ProjectItem) => {
    onSelect(project)
    if (dismiss) {
      dismiss()
    } else {
      await showAlert("已选择项目", `${project.name}（请点击左上角返回）`)
    }
  }

  return (
    <ScrollView
      tint="systemBlue"
      background="systemGroupedBackground"
      navigationTitle="选择项目"
      navigationBarTitleDisplayMode="inline"
    >
      <VStack spacing={10} padding={{ horizontal: 16, vertical: 10 }}>
        <HStack
          spacing={8}
          padding={{ horizontal: 12, vertical: 10 }}
          background="secondarySystemGroupedBackground"
          clipShape={{ type: "rect", cornerRadius: 12 }}
        >
          <Image systemName="magnifyingglass" foregroundStyle="secondary" />
          <TextField
            title="搜索"
            prompt="搜索项目名称"
            value={keyword}
            onChanged={setKeyword}
          />
          {keyword ? (
            <Button action={() => setKeyword("")}>
              <Image systemName="xmark.circle.fill" foregroundStyle="secondary" />
            </Button>
          ) : null}
          <Button
            title={loading ? "搜索中" : "搜索"}
            action={() => loadProjects(1, keyword)}
          />
        </HStack>

        {projects.length === 0 ? (
          <HStack
            padding={{ horizontal: 16, vertical: 24 }}
            background="secondarySystemGroupedBackground"
            clipShape={{ type: "rect", cornerRadius: 12 }}
          >
            <Spacer />
            <Text font="body" foregroundStyle="secondary">
              {loading ? "正在加载项目..." : "未找到匹配的项目"}
            </Text>
            <Spacer />
          </HStack>
        ) : (
          projects.map((p) => (
            <Button key={p.id} action={() => handleChoose(p)}>
              <VStack
                alignment="leading"
                spacing={10}
                padding={{ horizontal: 14, vertical: 12 }}
                frame={{ maxWidth: "infinity", alignment: "leading" }}
                background="secondarySystemGroupedBackground"
                clipShape={{ type: "rect", cornerRadius: 12 }}
              >
                <Text font="headline" foregroundStyle="label">
                  {p.name}
                </Text>
                <HStack>
                  <Text font="footnote" foregroundStyle="gray">
                    {p.parentCodeTypeName || "-"}
                  </Text>
                  <Spacer />
                  <Text font="footnote" foregroundStyle="gray">
                    {p.responsiblePersonName || ""}
                  </Text>
                </HStack>
              </VStack>
            </Button>
          ))
        )}

        {projects.length > 0 && hasMore ? (
          <HStack
            padding={{ horizontal: 14, vertical: 12 }}
            background="secondarySystemGroupedBackground"
            clipShape={{ type: "rect", cornerRadius: 12 }}
          >
            <Spacer />
            <Button
              title={loadingMore ? "加载中..." : "加载更多"}
              action={() => loadProjects(pageNo + 1, keyword)}
            />
            <Spacer />
          </HStack>
        ) : null}
      </VStack>
    </ScrollView>
  )
}

function DailyReportAddPage({
  onAdded,
  onAuthExpired,
}: {
  onAdded: () => void
  onAuthExpired: () => void
}) {
  const user = getUserInfo()
  const userName = (user?.realname as string) || (user?.username as string) || "-"

  const [deptId, setDeptId] = useState<string>(
    String(user?.departIds || "").split(",")[0].trim()
  )
  const [deptName, setDeptName] = useState<string>(String(user?.orgCodeTxt || ""))

  const [reportTs, setReportTs] = useState<number>(Date.now())
  const [projectRows, setProjectRows] = useState<ProjectDetailRow[]>([
    createEmptyProjectRow(),
  ])
  const [workContent, setWorkContent] = useState<string>("")
  const [planContent, setPlanContent] = useState<string>("")
  const [remark, setRemark] = useState<string>("")
  const [submitting, setSubmitting] = useState<boolean>(false)

  useEffect(() => {
    resolveCurrentUserDept().then((dept) => {
      if (dept.id) setDeptId(dept.id)
      if (dept.name) setDeptName(dept.name)
    })
  }, [])

  const totalHours = Number(
    projectRows
      .reduce((sum, row) => {
        const val = parseFloat(row.workHours)
        return sum + (Number.isFinite(val) && val > 0 ? val : 0)
      }, 0)
      .toFixed(2)
  )

  const updateRow = (rowId: string, patch: Partial<ProjectDetailRow>) => {
    setProjectRows((prev) =>
      prev.map((row) => (row.rowId === rowId ? { ...row, ...patch } : row))
    )
  }

  const addRow = () => {
    setProjectRows((prev) => [...prev, createEmptyProjectRow()])
  }

  const removeRow = (rowId: string) => {
    setProjectRows((prev) =>
      prev.length > 1 ? prev.filter((row) => row.rowId !== rowId) : prev
    )
  }

  const handleSubmit = async () => {
    const validDetails: Array<{
      projectId: string
      projectName: string
      workHours: number
    }> = []

    for (let i = 0; i < projectRows.length; i++) {
      const row = projectRows[i]
      if (!row.projectId || !row.projectName) {
        await showAlert("提示", `第 ${i + 1} 条项目明细请选择项目`)
        return
      }
      const hours = parseFloat(row.workHours)
      if (!Number.isFinite(hours) || hours <= 0) {
        await showAlert("提示", `第 ${i + 1} 条项目明细请填写大于 0 的工时`)
        return
      }
      validDetails.push({
        projectId: row.projectId,
        projectName: row.projectName,
        workHours: hours,
      })
    }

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
        projectDetails: validDetails,
        reportDeptId: deptId,
        reportDeptName: deptName,
      })
      onAdded()
      await sendLocalNotification("工作日报提交成功", `日期：${reportDate} · 工时：${totalHours}h`)
      await showAlert("提交成功", `已提交 ${reportDate} 的工作日报，可点击左上角返回列表`)
      setProjectRows([createEmptyProjectRow()])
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
    <List tint="systemBlue" navigationTitle="新增工作日报" navigationBarTitleDisplayMode="inline">
      <Section header={<Text>基础信息</Text>}>
        <HStack>
          <Text>上报人</Text>
          <Spacer />
          <Text foregroundStyle="secondary">{userName}</Text>
        </HStack>
        <HStack>
          <Text>上报部门</Text>
          <Spacer />
          <Text foregroundStyle="secondary">{deptName || "-"}</Text>
        </HStack>
        <DatePicker
          title="日报日期"
          value={reportTs}
          onChanged={setReportTs}
          displayedComponents={["date"]}
        />
        <HStack>
          <Text>总工时</Text>
          <Spacer />
          <Text bold foregroundStyle="systemBlue">
            {totalHours} 小时
          </Text>
        </HStack>
      </Section>

      {projectRows.map((row, index) => (
        <Section
          key={row.rowId}
          header={index === 0 ? <Text>项目明细 *</Text> : undefined}
        >
          <HStack>
            <Text font="subheadline" bold foregroundStyle="systemBlue">
              项目明细 {index + 1}
            </Text>
            <Spacer />
            {projectRows.length > 1 ? (
              <Button
                title="删除"
                foregroundStyle="red"
                action={() => removeRow(row.rowId)}
              />
            ) : null}
          </HStack>

          <NavigationLink
            destination={
              <ProjectSelectPage
                onSelect={(project) =>
                  updateRow(row.rowId, {
                    projectId: project.id,
                    projectName: project.name,
                  })
                }
                onAuthExpired={onAuthExpired}
              />
            }
          >
            <HStack>
              <Text foregroundStyle="label">选择项目</Text>
              <Spacer />
              <Text
                foregroundStyle={row.projectName ? "label" : "systemBlue"}
                lineLimit={1}
              >
                {row.projectName || "请选择"}
              </Text>
            </HStack>
          </NavigationLink>

          <HStack>
            <Text foregroundStyle="label">工时（小时）</Text>
            <Spacer />
            <TextField
              title="工时"
              prompt="请输入工时"
              value={row.workHours}
              onChanged={(val) => updateRow(row.rowId, { workHours: val })}
            />
          </HStack>
        </Section>
      ))}

      <Section>
        <HStack>
          <Spacer />
          <Button title="+ 添加项目明细" action={addRow} />
          <Spacer />
        </HStack>
      </Section>

      <Section header={<Text>工作内容 *</Text>}>
        <TextField
          title="工作内容"
          prompt="请输入今日工作内容"
          value={workContent}
          onChanged={setWorkContent}
          axis="vertical"
          lineLimit={{ min: 4, max: 10 }}
        />
      </Section>

      <Section header={<Text>明日计划</Text>}>
        <TextField
          title="明日计划"
          prompt="请输入明日工作计划"
          value={planContent}
          onChanged={setPlanContent}
          axis="vertical"
          lineLimit={{ min: 4, max: 10 }}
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
    <ScrollView
      tint="systemBlue"
      background="systemGroupedBackground"
      navigationTitle="工作日报"
      navigationBarTitleDisplayMode="inline"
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
      <VStack spacing={10} padding={{ horizontal: 16, vertical: 10 }}>
        <Picker
          title="日报范围"
          value={scope}
          onChanged={handleScopeChange}
          pickerStyle="segmented"
        >
          <Text tag="mine">我的日报</Text>
          <Text tag="all">全部日报</Text>
        </Picker>

        {reports.length === 0 ? (
          <HStack
            padding={{ horizontal: 16, vertical: 24 }}
            background="secondarySystemGroupedBackground"
            clipShape={{ type: "rect", cornerRadius: 12 }}
          >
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
            const contentText = toSummaryText(
              item.workContent || item.todayWork || item.content || ""
            )
            return (
              <NavigationLink
                key={String(item.id || idx)}
                destination={<DailyReportDetailPage item={item} />}
              >
                <VStack
                  alignment="leading"
                  spacing={8}
                  padding={{ horizontal: 14, vertical: 12 }}
                  frame={{ maxWidth: "infinity", alignment: "leading" }}
                  background="secondarySystemGroupedBackground"
                  clipShape={{ type: "rect", cornerRadius: 12 }}
                >
                  <HStack spacing={6}>
                    <Image
                      systemName="calendar"
                      font="subheadline"
                      foregroundStyle="systemBlue"
                    />
                    <Text font="headline" bold foregroundStyle="label">
                      {dateText}
                    </Text>
                    <Spacer />
                    {authorText ? (
                      <Text font="subheadline" foregroundStyle="secondary">
                        {authorText}
                      </Text>
                    ) : null}
                  </HStack>
                  <Text
                    font="subheadline"
                    lineLimit={3}
                    multilineTextAlignment="leading"
                    frame={{ maxWidth: "infinity", alignment: "leading" }}
                    foregroundStyle="label"
                  >
                    {contentText || "无正文内容"}
                  </Text>
                </VStack>
              </NavigationLink>
            )
          })
        )}

        {reports.length > 0 ? (
          <HStack
            padding={{ horizontal: 14, vertical: 12 }}
            background="secondarySystemGroupedBackground"
            clipShape={{ type: "rect", cornerRadius: 12 }}
          >
            <Spacer />
            {hasMore ? (
              <Button
                title={loadingMore ? "加载中..." : "加载更多"}
                action={() => loadPage(pageNo + 1, false)}
              />
            ) : (
              <Text foregroundStyle="secondary">没有更多了</Text>
            )}
            <Spacer />
          </HStack>
        ) : null}
      </VStack>
    </ScrollView>
  )
}
