/* ============================================================
 * 使用教程：快速上手、创作流程、示例模板、AI 说明、数据导出、常见问题
 * 依赖 app.js 提供的全局工具（state、api、$ / $$、h、openModal 等）
 * 本文件在 app.js 之前加载，只在调用时访问这些全局函数
 * ============================================================ */

/* ------------------------------ 示例模板 ------------------------------ */

const GUIDE_TEMPLATES = [
  {
    id: 'urban',
    name: '雨停之前',
    genre: '都市言情',
    lengthType: 'short',
    summary: '分手三年后，两人在同一场暴雨里重逢。',
    coreCouple: '林知夏 × 周叙',
    worldview: '现代南方小城，故事集中在梅雨季的一条老街。',
    characters: [
      { name: '林知夏', role: '女主', age: '27', gender: '女', personality: '克制、嘴硬心软', background: '独自经营一家旧书店', arc: '从逃避过去到主动争取', appearance: '常穿深色衬衫，袖口总沾着纸灰' },
      { name: '周叙', role: '男主', age: '29', gender: '男', personality: '沉默、行动派', background: '建筑设计师，三年前不告而别', arc: '学会把话说出口', appearance: '总背着一个磨旧的帆布包' }
    ],
    relations: [
      { from: '林知夏', to: '周叙', type: '旧爱', description: '分手三年后重逢，彼此都没有真正放下', strength: 80 }
    ],
    volumes: [{ title: '第一卷 重逢', chapters: [1, 2, 3] }],
    chapters: [
      {
        chapter: 1,
        title: '暴雨重逢',
        summary: '书店漏雨，周叙推门进来躲雨。',
        content:
          '雨点砸在玻璃上，像有人在外头敲门。林知夏把最后一箱旧书搬上架子，听见门铃响的时候，还以为是风。\n\n推门进来的人收起伞，雨水顺着伞骨往下滴。三年没见，周叙还是习惯站在离她两步远的地方。\n\n「借把伞。」他说。\n\n她看了看门外连成线的雨，又看了看他空着的手，忽然笑了一声：「你连借口都懒得编了。」'
      },
      {
        chapter: 2,
        title: '旧账',
        summary: '两人为三年前的分别争执，谁都不肯先说软话。',
        content:
          '「当年为什么走？」她背对着他整理书架，问得很轻，像怕惊动什么。\n\n周叙沉默了很久，久到她以为他不会回答。\n\n「说了你也未必信。」\n\n「那你就别说。」她把一本书塞回架子，力气大得整排书都晃了一下。'
      },
      {
        chapter: 3,
        title: '雨停之前',
        summary: '雨小了，分别的路口，两人终于各退一步。',
        content:
          '雨停在傍晚。街灯一盏盏亮起来，水洼里全是碎掉的光。\n\n周叙撑开那把旧伞，往她那边偏了偏：「送你回去。」\n\n林知夏没有拒绝。她走进伞下的时候，忽然想起很多年前，这个人也是这样，把整把伞都倾向她那边。'
      }
    ],
    outlines: [
      {
        type: 'plot',
        title: '剧情大纲',
        nodes: [
          { chapter: 1, title: '暴雨重逢', summary: '周叙躲雨进店，两人三年后第一次照面。' },
          { chapter: 2, title: '旧账', summary: '围绕三年前的离开爆发争执，情绪第一次摊开。' },
          { chapter: 3, title: '雨停之前', summary: '同撑一把伞，关系出现松动的可能。' }
        ]
      },
      {
        type: 'character',
        title: '人物大纲',
        nodes: [
          { chapter: 1, title: '林知夏', summary: '表面独立，实际一直在等一个解释。' },
          { chapter: 2, title: '周叙', summary: '当年离开另有隐情，习惯用行动代替解释。' }
        ]
      }
    ]
  },
  {
    id: 'mystery',
    name: '第二把钥匙',
    genre: '悬疑推理',
    lengthType: 'medium',
    summary: '雨夜的一通电话，把小城旧案重新翻了出来。',
    coreCouple: '',
    worldview: '常年阴雨的南方小城，旧钟楼是本地人默认的禁地。',
    characters: [
      { name: '陈默', role: '主角', age: '35', gender: '男', personality: '理性、固执、话少', background: '被停职的前刑警，如今开着修表铺', arc: '从只想自证清白到真正面对旧案' },
      { name: '苏青', role: '委托人', age: '26', gender: '女', personality: '谨慎、直觉敏锐', background: '失踪者的妹妹，独自追查两年', arc: '学会相信别人' },
      { name: '老郭', role: '配角', age: '52', gender: '男', personality: '圆滑、念旧', background: '现任警长，陈默的旧同事', arc: '在人情与真相之间做选择' }
    ],
    relations: [
      { from: '陈默', to: '苏青', type: '委托关系', description: '从互相试探到结成同盟', strength: 65 },
      { from: '陈默', to: '老郭', type: '旧同事', description: '彼此都留着旧案的话没说尽', strength: 55 }
    ],
    volumes: [
      { title: '第一卷 失踪', chapters: [1, 2] },
      { title: '第二卷 真相', chapters: [3, 4] }
    ],
    chapters: [
      {
        chapter: 1,
        title: '雨夜的电话',
        summary: '苏青带着两年前的卷宗找到修表铺。',
        content:
          '修表铺的灯到十一点才灭。陈默正准备拉下卷帘门，电话响了。\n\n对方只说了一句话：「我知道你当年为什么停职。」\n\n雨声很大，他把手机贴得更近，听见那头有钟表走动的声音——很慢，一下，一下，像有人在数着什么。'
      },
      {
        chapter: 2,
        title: '第二把钥匙',
        summary: '失踪者留下的钥匙打开了一只不属于他的柜子。',
        content:
          '苏青把钥匙推过桌面：「他的公寓里只有一把钥匙，可锁匠说，这锁是双芯的。」\n\n陈默捏起那把钥匙，对着灯看。齿痕很新，新得不像两年前的东西。'
      },
      {
        chapter: 3,
        title: '不在场证明',
        summary: '老郭给出的证明完美得过分，反而露出破绽。',
        content:
          '「那晚我在局里值班，监控能作证。」老郭把烟按灭，说得很平静。\n\n陈默点点头，没再问。他只是注意到，老郭说这句话的时候，先看了一眼墙上的钟。'
      },
      {
        chapter: 4,
        title: '最后一班车',
        summary: '旧钟楼下，所有线索在末班车开出前对上。',
        content:
          '末班车十一点半发车。陈默站在钟楼底下，听见头顶的钟声比平时慢了半拍。\n\n苏青在电话那头呼吸很轻：「你确定他会来？」\n\n「他已经在楼上了。」陈默说。'
      }
    ],
    outlines: [
      {
        type: 'plot',
        title: '剧情大纲',
        nodes: [
          { chapter: 1, title: '雨夜的电话', summary: '神秘来电与两年前的旧案重新挂上钩。' },
          { chapter: 2, title: '第二把钥匙', summary: '物证出现矛盾，失踪案可能不是简单的离家出走。' },
          { chapter: 3, title: '不在场证明', summary: '老郭的证词过于完美，主角开始怀疑内部。' },
          { chapter: 4, title: '最后一班车', summary: '钟楼对峙，真相与代价同时到来。' }
        ]
      },
      {
        type: 'setting',
        title: '设定大纲',
        nodes: [
          { chapter: 1, title: '旧钟楼', summary: '本地禁地，钟声总比标准时间慢半拍。' },
          { chapter: 2, title: '双芯锁', summary: '关键物证，暗示有人配过第二把钥匙。' }
        ]
      }
    ]
  },
  {
    id: 'xuanhuan',
    name: '长夜剑歌',
    genre: '玄幻',
    lengthType: 'long',
    summary: '被逐出山门的扫地少年，在长夜降临前重新握剑。',
    coreCouple: '沈砚 × 云栖',
    worldview: '九州将入长夜，剑气是唯一能照亮黑夜的东西；山门以剑冢封印上古之物。',
    characters: [
      { name: '沈砚', role: '主角', age: '17', gender: '男', personality: '倔强、记仇也记恩', background: '山门外门扫地杂役，被逐后带着半截断剑离开', arc: '从只想证明自己到愿意为他人执剑' },
      { name: '云栖', role: '师尊', age: '未知', gender: '女', personality: '冷淡、护短', background: '剑冢守剑人，背负着不能下山的誓约', arc: '在守誓与救人之间做出选择' },
      { name: '韩阙', role: '反派', age: '40', gender: '男', personality: '温和外表下的极端', background: '掌教首徒，主张以长夜换长生', arc: '从执念走向自我毁灭' }
    ],
    relations: [
      { from: '沈砚', to: '云栖', type: '师徒', description: '一个不肯认命，一个不肯下山的师徒', strength: 75 },
      { from: '沈砚', to: '韩阙', type: '宿敌', description: '断剑之仇与道念之争', strength: 90 }
    ],
    volumes: [
      { title: '第一卷 山门', chapters: [1, 2] },
      { title: '第二卷 试剑', chapters: [3, 4] },
      { title: '第三卷 长夜', chapters: [5] }
    ],
    chapters: [
      {
        chapter: 1,
        title: '扫地少年',
        summary: '沈砚在山门扫地三年，第一次看见剑冢开门。',
        content:
          '沈砚扫到第三百级石阶的时候，听见山门深处传来一声闷响。\n\n那是剑冢开门的声音。三年里他听过两次，每一次之后，都有人再也没回来。\n\n他把扫帚靠在石栏上，握住了怀里那半截断剑。'
      },
      {
        chapter: 2,
        title: '被逐',
        summary: '韩阙以偷学剑法为由将他逐出山门。',
        content:
          '「外门杂役，私窥剑谱，按律当逐。」韩阙的声音不高，却传遍了整个演武场。\n\n沈砚抬起头，看着他温和的眼睛，忽然明白了一件事——对方早就知道他怀里藏着什么。'
      },
      {
        chapter: 3,
        title: '剑冢',
        summary: '云栖在剑冢深处等他，交给他一个选择。',
        content:
          '剑冢里没有风，只有剑。成千上万把剑插在黑暗里，像一片沉默的森林。\n\n云栖坐在最深处，膝上横着一把无鞘的剑：「你带着断剑走到这里，是想让它重新出鞘，还是想让我替你收尸？」'
      },
      {
        chapter: 4,
        title: '试剑',
        summary: '沈砚第一次真正出剑，代价是断剑再折一寸。',
        content:
          '第一剑落下的时候，沈砚听见断剑在响，不是金铁声，更像是有人在低声唱。\n\n剑光只亮了半息，却把整座剑冢照得雪白。\n\n云栖站在光里，很久没有说话。'
      },
      {
        chapter: 5,
        title: '长夜将至',
        summary: '长夜提前降临，山门与剑冢同时告急。',
        content:
          '天黑得不正常。沈砚抬头的时候，连最后一点星子都没了。\n\n远处山门的方向传来钟声，一共九下。\n\n九下之后，长夜就真的来了。'
      }
    ],
    outlines: [
      {
        type: 'plot',
        title: '剧情大纲',
        nodes: [
          { chapter: 1, title: '扫地少年', summary: '主角登场，剑冢开门埋下伏笔。' },
          { chapter: 2, title: '被逐', summary: '韩阙借故驱逐主角，断剑成为关键道具。' },
          { chapter: 3, title: '剑冢', summary: '云栖现身，给出出鞘或收尸的选择。' },
          { chapter: 4, title: '试剑', summary: '第一次出剑，展示天赋也付出代价。' },
          { chapter: 5, title: '长夜将至', summary: '长夜提前降临，主线危机正式启动。' }
        ]
      },
      {
        type: 'character',
        title: '人物大纲',
        nodes: [
          { chapter: 1, title: '沈砚', summary: '倔强、记恩，执念是让断剑重新出鞘。' },
          { chapter: 2, title: '云栖', summary: '守誓不下山，却在剑冢里破了例。' },
          { chapter: 3, title: '韩阙', summary: '温和的极端主义者，以长夜换长生。' }
        ]
      },
      {
        type: 'detail',
        title: '细纲',
        nodes: [
          { chapter: 1, title: '第一场出剑', summary: '剑光只亮半息，断剑再折一寸，为后文重铸埋线。' }
        ]
      }
    ]
  }
];

/* ------------------------------ 视图渲染 ------------------------------ */

function renderGuide() {
  const tplCards = GUIDE_TEMPLATES.map((t) => {
    const chapterCount = (t.chapters || []).length;
    const volumeCount = (t.volumes || []).length;
    return `
      <div class="guide-tpl">
        <h3>${h(t.name)}</h3>
        <div class="meta">${h(LENGTH_LABELS[t.lengthType] || '长篇')} · ${h(t.genre)} · ${chapterCount} 章 · ${volumeCount} 卷</div>
        <p>${h(t.summary)}</p>
        <ul>
          <li>角色：${h(t.characters.map((c) => c.name).join(' / '))}</li>
          <li>大纲：${h(t.outlines.map((o) => o.title).join(' + '))}</li>
        </ul>
        <div class="actions">
          <button class="btn btn-sm" data-preview="${t.id}">查看内容</button>
          <button class="btn btn-sm btn-primary" data-create="${t.id}">一键创建</button>
        </div>
      </div>`;
  }).join('');

  $('#viewGuide').innerHTML = `
    <div class="page-head">
      <div>
        <h1 class="page-title">使用教程</h1>
        <p class="page-sub">从空白到成稿：设定 → 大纲 → 分卷写作 → AI 打磨</p>
      </div>
      <div class="page-actions">
        <button class="btn" id="guideBack">返回</button>
        <button class="btn btn-primary" id="guideNew">新建作品</button>
      </div>
    </div>

    <div class="guide-layout">
      <nav class="guide-side">
        <a href="#g-start">① 快速上手</a>
        <a href="#g-flow">② 创作流程</a>
        <a href="#g-templates">③ 示例模板</a>
        <a href="#g-ai">④ AI 怎么用</a>
        <a href="#g-data">⑤ 数据与导出</a>
        <a href="#g-faq">⑥ 常见问题</a>
      </nav>

      <div class="guide-body">
        <section class="guide-section" id="g-start">
          <h2>① 快速上手</h2>
          <p>四步就能开始写第一本作品，所有数据都保存在本机。</p>
          <div class="guide-steps">
            <div class="guide-step"><b>1. 新建作品</b><p>选择篇幅：长篇 / 中篇 / 短篇，填一句话梗概。</p></div>
            <div class="guide-step"><b>2. 建立设定</b><p>在世界观记录地理、势力、规则；在角色页添加人物。</p></div>
            <div class="guide-step"><b>3. 规划大纲</b><p>可建多本大纲，用列表或导图梳理剧情节点。</p></div>
            <div class="guide-step"><b>4. 分卷写作</b><p>先建分卷，再在卷内建章节写正文，自动保存。</p></div>
          </div>
        </section>

        <section class="guide-section" id="g-flow">
          <h2>② 完整创作流程</h2>
          <p>照着做一遍，就能掌握全部核心功能。</p>
          <ol class="guide-flow">
            <li><b>新建作品</b>：点右上角「新建作品」，选好篇幅与题材。</li>
            <li><b>概览</b>：填写梗概、核心 CP 与世界观，随时可改。</li>
            <li><b>角色</b>：添加主角与配角；顶部搜索框可按姓名、性格、背景快速找人。</li>
            <li><b>关系图</b>：把人物连起来，标注关系与强度。</li>
            <li><b>地图</b>：上传底图，添加势力与据点，框选区域；可让 AI 识图给出势力分配建议。</li>
            <li><b>大纲</b>：可分别建立剧情总纲、剧情大纲、细纲、人物大纲、小传、设定大纲；节点全部可改，导图里点章节分组还能批量改章节号。</li>
            <li><b>写作</b>：先「+ 分卷」，再在卷内「+ 章节」；左侧分卷可折叠，正文输入后 1 秒自动保存。</li>
            <li><b>AI 打磨</b>：配置模型后，写作页可用 AI 续写、扩写、润色（未配置时按钮自动隐藏）。</li>
            <li><b>随时提问</b>：顶部「AI 助手」可打开剧情问答与剧情修改，修改结果能直接写回章节。</li>
          </ol>
        </section>

        <section class="guide-section" id="g-templates">
          <h2>③ 示例模板</h2>
          <p>一键创建带角色、关系、大纲、分卷和示例正文的作品，用来熟悉界面；随时可以删除。</p>
          <div class="guide-templates">${tplCards}</div>
        </section>

        <section class="guide-section" id="g-ai">
          <h2>④ AI 怎么用</h2>
          <p>AI 是可选能力：点右上角「AI 设置」填入接口地址、密钥、模型名即可启用。</p>
          <div class="guide-kv">
            <p><b>写作页三个按钮</b></p>
            <ul>
              <li><b>AI 续写</b>：紧接正文结尾往下写，结果追加到末尾。</li>
              <li><b>AI 扩写</b>：选中一段就扩写该段并替换选区；没选中则扩写整章。</li>
              <li><b>AI 润色</b>：不改变情节，修病句、调节奏，输出完整正文替换原稿。</li>
            </ul>
            <p><b>其他 AI 入口</b>：整体大纲生成、世界观扩写、碎片整理、人设一致性校验、桥段与伏笔、感情线设计等，都在对应页面或右下角 AI 工具箱里。</p>
            <p><b>地图识图</b>：在地图页点「AI 识图分析势力」，会把底图与现有势力一起交给模型；建议的势力可勾选后一键加入地图。模型不支持图像时会自动改为按文字设定分析。</p>
            <p><b>AI 助手</b>：顶部按钮打开抽屉，「剧情问答」适合问设定与逻辑问题，「剧情修改」可按要求改写章节正文并写回。</p>
            <p>所有 AI 结果都会先显示，确认后才写入，不会静默覆盖你的内容。</p>
          </div>
        </section>

        <section class="guide-section" id="g-data">
          <h2>⑤ 数据与导出</h2>
          <p>运行时数据是本地 JSON；每次保存还会同步一份 Markdown 到 <code>works/</code>，方便提交到 Git / GitHub。</p>
          <pre class="guide-code">data/proj-xxxxxx/
  ├── project.json    结构化数据（角色/关系/大纲/分卷/正文）
  └── outline.md      自动生成的大纲
works/&lt;作品名&gt;/
  ├── outline.md      大纲副本
  └── chapters/
      ├── 001-第一章.md
      └── 002-第二章.md</pre>
          <p>章节改名或删除后，<code>works/</code> 中对应文件会自动清理；作品改名时旧目录也会移除。</p>
        </section>

        <section class="guide-section" id="g-faq">
          <h2>⑥ 常见问题</h2>
          <details><summary>写作页看不到章节？</summary><p>旧项目的章节会先显示在「未分卷」里；新建分卷后，可在章节工具栏把章节改到对应分卷。若页面样式异常，按 Ctrl+F5 强制刷新。</p></details>
          <details><summary>AI 按钮不显示？</summary><p>说明还没有配置模型。点右上角「AI 设置」填写接口地址、密钥与模型名，连接测试通过后保存即可。</p></details>
          <details><summary>AI 识图说读不到地图怎么办？</summary><p>先确认当前模型支持图像输入（如多模态模型）。不支持时工具会自动退回按文字设定分析，并在提示里说明；此时可以补齐世界观与势力描述，分析质量依然可用。</p></details>
          <details><summary>删除分卷会删掉正文吗？</summary><p>不会。卷内章节会回到「未分卷」，正文、字数与状态都保留。</p></details>
          <details><summary>大纲节点能改哪些内容？</summary><p>标题、章节号、状态、概述、详情、地点、时间、伏笔、出场角色都可以改；导图里点节点、章节分组、根节点都能打开对应表单。</p></details>
          <details><summary>数据会上传到云端吗？</summary><p>不会。数据和密钥都保存在本机；只有你自己把 <code>works/</code> 提交到仓库时，章节内容才会进入 Git。</p></details>
        </section>
      </div>
    </div>`;

  $('#guideBack').onclick = closeGuide;
  $('#guideNew').onclick = () => {
    // 关闭教程后再弹新建表单，避免层级叠加
    $('#viewGuide').classList.add('hidden');
    $('#viewProjects').classList.remove('hidden');
    state.project = null;
    $('#topbarProject').textContent = '';
    loadProjects();
    openProjectForm();
  };
  $$('[data-preview]', $('#viewGuide')).forEach((b) => {
    b.onclick = () => showTemplatePreview(GUIDE_TEMPLATES.find((t) => t.id === b.dataset.preview));
  });
  $$('[data-create]', $('#viewGuide')).forEach((b) => {
    b.onclick = () => createFromTemplate(GUIDE_TEMPLATES.find((t) => t.id === b.dataset.create), b);
  });
}

function openGuide() {
  // 写作页可能还有未保存正文，先落盘
  if (state.view === 'writing' && window.WritingView) window.WritingView.flush();
  state.guideReturn = state.project ? state.project.id : null;
  $('#viewProjects').classList.add('hidden');
  $('#viewProject').classList.add('hidden');
  $('#viewGuide').classList.remove('hidden');
  $('#navTabs').classList.add('hidden');
  $('#topbarProject').textContent = '';
  renderGuide();
  window.scrollTo(0, 0);
}

function closeGuide() {
  $('#viewGuide').classList.add('hidden');
  $('#navTabs').classList.remove('hidden');
  if (state.guideReturn) {
    const id = state.guideReturn;
    state.guideReturn = null;
    openProject(id);
    return;
  }
  state.project = null;
  $('#viewProjects').classList.remove('hidden');
  loadProjects();
}

/* ------------------------------ 模板预览与创建 ------------------------------ */

function showTemplatePreview(tpl) {
  if (!tpl) return;
  const charRows = tpl.characters
    .map((c) => `<li><b>${h(c.name)}</b> · ${h(c.role)}　${h(c.personality || '')}</li>`)
    .join('');
  const outlineRows = tpl.outlines
    .map(
      (o) =>
        `<li><b>${h(o.title)}</b>（${o.nodes.length} 个节点）<br/><span class="hint">${h(
          o.nodes.map((n) => n.title).join(' → ')
        )}</span></li>`
    )
    .join('');
  const volumeRows = tpl.volumes
    .map((v) => `<li>${h(v.title)}：第 ${v.chapters.join('、')} 章</li>`)
    .join('');
  const { root, close } = openModal({
    title: `模板预览 · ${tpl.name}`,
    wide: true,
    body: `
      <p style="margin-top:0;font-size:13px;color:var(--text-2)">${h(tpl.summary)}</p>
      <div class="guide-preview">
        <div>
          <h4>角色</h4>
          <ul>${charRows}</ul>
        </div>
        <div>
          <h4>大纲</h4>
          <ul>${outlineRows}</ul>
        </div>
        <div>
          <h4>分卷与章节</h4>
          <ul>${volumeRows}</ul>
        </div>
      </div>`,
    footer: `<button class="btn" data-close>关闭</button><button class="btn btn-primary" id="tplCreate">创建示例作品</button>`
  });
  $('#tplCreate', root).onclick = () => {
    close();
    createFromTemplate(tpl);
  };
}

/** 按模板创建完整示例作品：项目 → 世界观 → 角色 → 关系 → 分卷 → 章节 → 大纲节点 */
async function createFromTemplate(tpl, btn) {
  if (!tpl) return;
  if (btn) {
    btn.disabled = true;
    btn.textContent = '创建中…';
  }
  try {
    const project = await api('/api/projects', 'POST', {
      name: `示例 · ${tpl.name}`,
      summary: tpl.summary,
      genre: tpl.genre,
      lengthType: tpl.lengthType,
      coreCouple: tpl.coreCouple || ''
    });

    await api(`/api/projects/${project.id}`, 'PUT', { worldview: tpl.worldview || '' });

    // 角色：批量创建后按姓名映射 ID，关系接口只认角色 ID
    const chars = await api(`/api/projects/${project.id}/characters/batch`, 'POST', {
      characters: tpl.characters
    });
    const idByName = new Map(chars.map((c) => [c.name, c.id]));
    const relations = (tpl.relations || [])
      .map((r) => ({ ...r, from: idByName.get(r.from), to: idByName.get(r.to) }))
      .filter((r) => r.from && r.to);
    if (relations.length) {
      await api(`/api/projects/${project.id}/relations/batch`, 'POST', { relations });
    }

    // 分卷：记录标题 → ID，供章节归属使用
    const volumeIds = new Map();
    for (const v of tpl.volumes || []) {
      const created = await api(`/api/projects/${project.id}/volumes`, 'POST', { title: v.title });
      volumeIds.set(v.title, created.id);
    }

    for (const ch of tpl.chapters || []) {
      const vol = (tpl.volumes || []).find((v) => (v.chapters || []).includes(ch.chapter));
      await api(`/api/projects/${project.id}/chapters`, 'POST', {
        title: ch.title,
        chapter: ch.chapter,
        content: ch.content || '',
        summary: ch.summary || '',
        volumeId: vol ? volumeIds.get(vol.title) : null
      });
    }

    // 大纲：项目自带的默认剧情大纲直接补节点，其余大纲新建后再写节点
    const fresh = await api(`/api/projects/${project.id}`);
    const plot = fresh.outlines.find((o) => o.type === 'plot') || fresh.outlines[0];
    for (const ol of tpl.outlines || []) {
      let outlineId = plot ? plot.id : null;
      if (ol.type !== 'plot' || !outlineId) {
        const created = await api(`/api/projects/${project.id}/outlines`, 'POST', {
          type: ol.type,
          title: ol.title,
          description: ol.description || ''
        });
        outlineId = created.id;
      }
      await api(`/api/projects/${project.id}/outlines/${outlineId}/nodes/batch`, 'POST', {
        nodes: ol.nodes
      });
    }

    $('#viewGuide').classList.add('hidden');
    $('#navTabs').classList.remove('hidden');
    state.guideReturn = null;
    await loadProjects();
    toast('示例作品已创建，按「大纲 → 写作」的顺序看看效果吧', 'success');
    await openProject(project.id);
  } catch (e) {
    toast(`创建示例失败：${e.message}`, 'error');
    if (btn) {
      btn.disabled = false;
      btn.textContent = '一键创建';
    }
  }
}
