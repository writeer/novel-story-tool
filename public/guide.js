/* ============================================================
 * 使用教程：快速上手、创作流程、示例模板、AI 说明、数据导出、常见问题
 * 依赖 app.js 提供的全局工具（state、api、$ / $$、h、openModal 等）
 * 本文件在 app.js 之前加载，只在调用时访问这些全局函数
 * ============================================================ */

/* ------------------------------ 示例模板 ------------------------------ */

const GUIDE_TEMPLATES = [
  {
    id: 'diyu',
    name: '生死簿上无名之人',
    genre: '神道 / 悬疑',
    lengthType: 'medium',
    summary: '小城接连有人死而复生，验尸的仵作发现，他们的影子先一步进了地府。',
    coreCouple: '沈砚 × 崔令仪',
    worldview:
      '故事发生在虚构的临水县与它地下的阴司之间。地府体系取自中国民间信仰、道教与佛教融合后的常见说法，并做了小说化改编：东岳大帝与酆都大帝并称幽冥主宰，下辖十殿阎罗；各殿设判官、功曹与鬼差，城隍、土地负责阳间一地的阴事上报。亡魂经鬼门关、黄泉路、望乡台、奈何桥，饮孟婆汤忘却前尘，最后由转轮王按功过发放六道轮回。各地宫观与善书对名号、职司说法不一，本书只取其中一条自洽的脉络：生死簿由阴律司掌管，判官笔可勾改寿数——后一条是本书的核心虚构设定。',
    characters: [
      { name: '沈砚', role: '男主', age: '26', gender: '男', personality: '冷静、克制，对死人比活人有耐心', background: '临水县仵作，天生能看见影子；父亲七年前做走无常失踪', arc: '从只想查明父亲下落，到愿意替无名者讨一个名字', appearance: '手指常年沾着石灰，袖口藏一把验尸小刀' },
      { name: '崔令仪', role: '女主', age: '外表二十余', gender: '女', personality: '守规矩、嘴硬，对阳间有隐秘的好奇', background: '阴律司判官，掌生死簿校勘，生前是唐代女史', arc: '从只认律条，到愿意为活人破一次例', appearance: '墨绿官袍，腰间悬一支没有笔尖的判官笔' },
      { name: '陆之道', role: '反派', age: '外表四十', gender: '男', personality: '圆滑、笑面，擅长把私心说成公理', background: '查察司判官，掌阳间投往阴司的状纸', arc: '从自辩「替天行道」到被业镜照出真心的狼狈', appearance: '官袍一丝不乱，指节上有一道旧墨痕' },
      { name: '阿箬', role: '重要配角', age: '十六', gender: '女', personality: '天真，记性却好得吓人', background: '孟婆亭熬汤的少女，记得每个不肯喝汤的人', arc: '从守着汤锅，到第一次替人倒掉一碗汤', appearance: '总系一条洗旧的红绳，手腕上有汤渍' },
      { name: '钟馗', role: '配角', age: '不详', gender: '男', personality: '暴烈、直性，认恶不认人', background: '罚恶司判官，民间传说中捉鬼的神祇', arc: '从只认恶鬼，到承认活人也会作恶', appearance: '铁面虬髯，腰间铁链从不离身' },
      { name: '老周', role: '配角', age: '61', gender: '男', personality: '谨慎、念旧，能不说就不说', background: '城隍庙庙祝，暗中替阴司跑腿，知晓走无常的规矩', arc: '从明哲保身，到把七年前的真相说出口', appearance: '总穿一件洗得发白的灰布褂子' }
    ],
    relations: [
      { from: '沈砚', to: '崔令仪', type: '查案搭档', description: '一个要查父亲的下落，一个要补生死簿的漏洞，从互相提防到并肩', strength: 82 },
      { from: '崔令仪', to: '陆之道', type: '同僚对立', description: '同掌判官之权，一个守律，一个把律条当生意', strength: 70 },
      { from: '沈砚', to: '老周', type: '半个师徒', description: '老周教他烧路引、认阴差，却始终瞒着七年前那一夜', strength: 65 },
      { from: '崔令仪', to: '阿箬', type: '旧识', description: '崔令仪每次押魂过桥，都会在孟婆亭停一停', strength: 55 },
      { from: '陆之道', to: '钟馗', type: '同僚提防', description: '一个怕铁链，一个嫌查案慢，彼此都留着后手', strength: 48 }
    ],
    volumes: [
      { title: '第一卷 还魂', chapters: [1, 2] },
      { title: '第二卷 判官笔', chapters: [3, 4, 5] }
    ],
    chapters: [
      {
        chapter: 1,
        title: '影子先走',
        summary: '三名死者接连还魂，沈砚复验时发现他们都没有影子。',
        content:
          '临水县七月里死了三个人，又都活了过来。\n\n沈砚第一次验的是米铺掌柜。人断气三日，棺盖都钉了，第四日清晨却坐在自家门槛上喝粥。他去复验，只看出一样不对：日头底下，那人没有影子。\n\n「影子呢？」他问。\n\n掌柜笑着往城隍庙的方向抬了抬下巴：「先走一步，替我排队去了。」\n\n当天夜里，沈砚在停尸房的青砖上看见一行湿脚印，脚尖朝外，一路出了门。脚印没有主人。'
      },
      {
        chapter: 2,
        title: '路引',
        summary: '沈砚烧路引入冥，在鬼门关被崔令仪拦下，得知自己七年前就该死了。',
        content:
          '城隍庙的老周把一张黄纸推过来，纸上朱砂写着生辰，末尾盖着半枚阴印。\n\n「烧了它，你就能进去。」老周说，「但记住，进去的是魂，回来的得是你自己。」\n\n沈砚把纸凑到烛上。火苗窜起来的一瞬，庙外的雨声停了，接着是铁链拖过石板的声音。\n\n鬼门关前，一个穿墨绿官袍的女子拦在他面前，手里翻着一本薄册。\n\n「沈砚。」她抬眼，「生死簿上，你七年前就该死了。谁替你改的？」'
      },
      {
        chapter: 3,
        title: '望乡台',
        summary: '两人在望乡台看到「买寿」的现场，线索指向查察司。',
        content:
          '望乡台上能看见阳间。\n\n崔令仪指着台下：米铺掌柜正把一锭银子塞进一位老妇手里，老妇的儿子躺在榻上，脸色灰败，胸口却还起伏。\n\n「他买的是别人的寿。」她说，「阴律司查了三个月，只查到查察司的印。」\n\n「查察司管什么？」\n\n「管阳间投往阴司的状纸。」她合上册子，「也就是说，我们查的每一封状纸，都先过他手。」\n\n台下忽然起了雾，一个笑吟吟的声音从雾里传来：「崔判官，背后议人，不合律条。」'
      },
      {
        chapter: 4,
        title: '业镜',
        summary: '业镜照出陆之道篡改生死簿，钟馗当场拿人。',
        content:
          '第五殿前有一面镜子，照人不照脸，只照没说过的话。\n\n陆之道站在镜前，衣冠整齐，笑容还在。镜子里却映出另一副模样：他在灯下抄生死簿，一笔一笔，把将死者的名字挪到别人名下。\n\n「人间有人求寿，阴间有人求钱。」他理了理袖口，「我不过是让两边都如愿。」\n\n钟馗的铁链先落下来。崔令仪没有看他，只翻开簿子，找到那一页被涂改过的地方。\n\n墨迹下面，压着沈砚的名字。'
      },
      {
        chapter: 5,
        title: '无名之人',
        summary: '崔令仪补写沈砚的名字，代价是他忘了这一夜。',
        content:
          '「你的名字是被人借走的。」崔令仪说，「七年前你父亲做了走无常，替人勾魂，也替你挡了一笔。」\n\n沈砚想起老周说过的话：回来的得是你自己。\n\n她提笔，在那页空白上重新写下「沈砚」二字。笔尖没有墨，字却慢慢渗出来。\n\n「这样你就归我管了。」她把簿子合上，声音很轻。\n\n醒来时他躺在城隍庙的长凳上，雨已经停了。老周递给他一碗热水，问他记不记得昨晚。\n\n他摇头。只是抬手时，袖口里掉出一根墨绿色的线头。'
      }
    ],
    outlines: [
      {
        type: 'plot',
        title: '剧情大纲',
        nodes: [
          { chapter: 1, title: '影子先走', summary: '三名死者还魂，沈砚发现他们都没有影子，湿脚印指向城隍庙。' },
          { chapter: 2, title: '路引', summary: '沈砚烧路引入冥，鬼门关被崔令仪拦下，得知自己七年前已死。' },
          { chapter: 3, title: '望乡台', summary: '两人查到阳间「买寿」勾当，线索直指查察司陆之道。' },
          { chapter: 4, title: '业镜', summary: '业镜照出陆之道篡改生死簿，钟馗拿人，涂改页下压着沈砚的名字。' },
          { chapter: 5, title: '无名之人', summary: '崔令仪补写沈砚的名字，沈砚失去这段记忆，只留下一根线头。' }
        ]
      },
      {
        type: 'setting',
        title: '设定大纲',
        nodes: [
          { chapter: 1, title: '地府格局', summary: '鬼门关—黄泉路—望乡台—奈何桥—十殿，本书的固定路线。' },
          { chapter: 2, title: '十殿与判官', summary: '十王逐殿审魂，判官掌文书；本书重点写阴律司与查察司。' },
          { chapter: 3, title: '城隍与土地', summary: '阳间基层阴事由城隍、土地上报，老周是城隍庙的活人差役。' },
          { chapter: 4, title: '生死簿', summary: '记寿数，涂改会留下墨痕，是全书核心物证。' },
          { chapter: 5, title: '判官笔', summary: '无尖之笔，落墨即改；只有判官本人能执笔。' },
          { chapter: 6, title: '孟婆汤', summary: '忘前尘；不肯喝的人，会记住一个不该记得的名字。' },
          { chapter: 7, title: '业镜', summary: '照未说出口的念头，用来定陆之道的罪。' },
          { chapter: 8, title: '六道轮回', summary: '终审后由转轮王发放，买寿者来世入畜生道。' }
        ]
      },
      {
        type: 'character',
        title: '人物大纲',
        nodes: [
          { chapter: 1, title: '沈砚', summary: '查父亲的下落，也查自己为什么还活着。' },
          { chapter: 2, title: '崔令仪', summary: '守了三百年的律条，第一次想替活人改一次。' },
          { chapter: 3, title: '陆之道', summary: '把贪念包装成「两边都如愿」，最终败在业镜下。' },
          { chapter: 4, title: '阿箬', summary: '记得所有不肯喝汤的人，也记得沈砚父亲。' },
          { chapter: 5, title: '钟馗', summary: '只认恶鬼，直到看见活人作恶的证据。' },
          { chapter: 6, title: '老周', summary: '七年前替阴司跑腿的人，欠沈家一个交代。' }
        ]
      }
    ],
    world: [
      // 说明：条目综合民间信仰、道教与佛教常见说法，各地宫观与善书细节有出入；标「本书设定」的为小说虚构。
      { name: '酆都（罗酆山）', category: '地理', description: '道教称北方罗酆山为阴府所在，山上有六宫、洞中六宫，为六天鬼神之宫；后世又把重庆酆都（丰都）附会为「鬼城」。本书取「山下有洞天」的意象。', tags: ['地府', '道教'] },
      { name: '鬼门关', category: '地理', description: '阴阳交界的第一道关，民间传说亡魂须持「路引」才能通过；《山海经》中度朔山鬼门、神荼郁垒的记载常被视为其远源。', tags: ['地府', '关隘'] },
      { name: '黄泉路', category: '地理', description: '过了鬼门关后的长路，民间想象路旁开满彼岸花。本书把黄泉路写成一条会记住脚印的路。', tags: ['地府'] },
      { name: '望乡台', category: '地理', description: '亡魂最后回望阳间之处。本书中望乡台能看见活人正在做的事，是查案的关键地点。', tags: ['地府'] },
      { name: '奈何桥与忘川', category: '地理', description: '忘川河分隔阴阳，河上为奈何桥。民间有桥分三层之说（善人、善恶兼半、恶人），各地说法不一；本书取「桥随人心高低」。', tags: ['地府'] },
      { name: '孟婆亭', category: '地理', description: '奈何桥边施汤之处，饮汤忘却前尘。孟婆身份民间有孟姜女、西汉孟婆等多种说法，本书将其设定为世代相传的差事。', tags: ['地府'] },
      { name: '东岳大帝', category: '势力', description: '东汉以来有「泰山治鬼」之说，东岳大帝被视为幽冥主宰之一；东岳庙设七十六司，各司有判官。与酆都大帝、十殿阎罗的谱系在民间长期并存。', tags: ['神系', '道教'] },
      { name: '酆都大帝', category: '势力', description: '道教尊奉的阴府最高神灵，全称北阴酆都大帝，统摄冥司。不同文献对其下属机构数目（七十五司、七十六司等）记载不一。', tags: ['神系', '道教'] },
      { name: '十殿阎罗', category: '势力', description: '唐末以来流行的冥府审判体系，十王各居一殿逐殿审魂；名号常见为秦广、楚江、宋帝、五官、阎罗、卞城、泰山、都市、平等、转轮，八、九殿顺序在部分文献中互换。', tags: ['神系', '佛教'] },
      { name: '地藏菩萨', category: '势力', description: '佛教幽冥教主，以「地狱未空，誓不成佛」的誓愿闻名（常见表述），与十王信仰在民间合流。', tags: ['神系', '佛教'] },
      { name: '太乙救苦天尊', category: '势力', description: '道教度亡神灵，寻声救苦，职司与地藏有重叠，体现佛道融合。', tags: ['神系', '道教'] },
      { name: '城隍', category: '势力', description: '城池守护神，南北朝兴起，明清以后被视为与阳官相对的「阴官」，掌本地阴间事务；庙中常配判官、黑白无常、牛头马面。', tags: ['神系', '地方'] },
      { name: '土地', category: '势力', description: '基层神祇，掌一方水土；民间相信土地会记录本地生老病死并上报城隍。', tags: ['神系', '地方'] },
      { name: '判官', category: '势力', description: '冥府文书与审判官。民间有「四大判官」之说：赏善司魏征、罚恶司钟馗、查察司陆之道、阴律司崔珏，属民间说法，并非统一经典。', tags: ['神系', '官职'] },
      { name: '黑白无常', category: '势力', description: '勾魂使者。民间传说黑白无常本名谢必安、范无咎，因守信而死，各地版本不同。', tags: ['鬼差'] },
      { name: '牛头马面', category: '势力', description: '地狱鬼卒形象，随佛教传入后与中国冥府差役结合，负责押解与行刑。', tags: ['鬼差'] },
      { name: '孟婆', category: '势力', description: '奈何桥边施汤者，掌忘却。本书把孟婆写成一份需要人接手的差事，而不是单一神灵。', tags: ['神系', '地府'] },
      { name: '钟馗', category: '势力', description: '民间传说中捉鬼的神祇，常被列入罚恶司；本书让他以罚恶司判官身份出场。', tags: ['神系', '捉鬼'] },
      { name: '生死簿', category: '物品', description: '记载阳间众生姓名与寿数。文学作品中常有勾改生死簿的情节（如《西游记》孙悟空勾簿、崔珏为唐太宗添寿），本书据此设定阴律司掌簿。', tags: ['核心道具'] },
      { name: '判官笔', category: '物品', description: '本书设定：传说中判官勾改生死簿所用之笔，经典里没有固定形制。这里把它写成一支没有笔尖的笔，落墨即改。', tags: ['本书设定', '核心道具'] },
      { name: '路引', category: '物品', description: '亡魂过关的凭证，源于古代通行文书；民间丧俗中有烧路引的做法。书中由城隍庙发放。', tags: ['民俗'] },
      { name: '孽镜台（业镜）', category: '物品', description: '殿前照见生前善恶的镜子，民间善书描述各异；本书中它能照出「未说出口的念头」。', tags: ['审判'] },
      { name: '三生石', category: '物品', description: '奈何桥边的石头，民间传说记前世、今生、来生，常见于爱情故事；「三生」观念来自佛教轮回。', tags: ['民俗'] },
      { name: '孟婆汤', category: '物品', description: '忘却前尘的汤。本书设定：不肯喝汤的人，会记住一个不该记得的名字。', tags: ['地府'] },
      { name: '功过与业力', category: '规则', description: '冥府按生前善恶功过审判，最终由转轮王发放六道投生；具体条目各家善书不同。', tags: ['审判'] },
      { name: '六道轮回', category: '规则', description: '天、人、阿修罗、畜生、饿鬼、地狱六道；前三种为三善道，后三种为三恶道（佛教常见分法）。', tags: ['轮回'] },
      { name: '十八层地狱', category: '规则', description: '常见名目包括拔舌、剪刀、铁树、孽镜、蒸笼、铜柱、刀山、寒冰、油锅、牛坑、石磨、火床、碓捣、血池、枉死城、磔刑、刀锯、阿鼻；顺序与归属各地说法不一，「十八层」通常指罪业层级而非垂直楼层。', tags: ['刑罚'] },
      { name: '走无常', category: '规则', description: '民间传说活人可充任阴差替冥府勾魂，需在梦中「出魂」；本书把它设为沈砚父亲失踪的原因。', tags: ['民俗', '本书设定'] },
      { name: '借寿与续命', category: '规则', description: '本书的核心虚构设定：通过篡改生死簿，把将死之人的寿数转给阳间买主；阴律视为重罪。', tags: ['本书设定', '核心冲突'] },
      { name: '十王信仰', category: '历史', description: '唐代《佛说预修十王生七经》《佛说地藏菩萨发心因缘十王经》被视为十殿体系的重要文献来源，此后与民间丧俗结合。', tags: ['源流'] },
      { name: '目连救母', category: '历史', description: '目连救母故事自晋代流传，演化为盂兰盆节超度亡魂的习俗，是地府题材最重要的民间叙事之一。', tags: ['故事', '民俗'] },
      { name: '唐太宗入冥', category: '历史', description: '《西游记》第十回写唐太宗魂游地府，崔判官为其添寿二十年，是「判官改簿」最著名的文学桥段。', tags: ['故事', '文学'] },
      { name: '席方平', category: '历史', description: '《聊斋志异》名篇，写席方平魂入冥府代父伸冤，层层上告城隍、郡司、冥王，揭露阴司受贿。', tags: ['故事', '文学'] },
      { name: '彼岸花', category: '其他', description: '民间与文学中黄泉路旁的接引花，红如血；植物学上为石蒜，花期不见叶。', tags: ['意象'] },
      { name: '阴阳眼', category: '其他', description: '本书设定：能看见亡魂与影子的天赋；沈砚的阴阳眼，来自父亲替他留下的一线生机。', tags: ['本书设定'] }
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
  }
];

// 体量大的设定模板单独放在 public/templates/ 下，避免 guide.js 过长
if (window.GUIDE_TEMPLATE_XIUXIAN) GUIDE_TEMPLATES.push(window.GUIDE_TEMPLATE_XIUXIAN);

/* ------------------------------ 视图渲染 ------------------------------ */

function renderGuide() {
  const tplCards = GUIDE_TEMPLATES.map((t) => {
    const chapterCount = (t.chapters || []).length;
    const volumeCount = (t.volumes || []).length;
    const worldCount = (t.world || []).length;
    // 纯设定模板没有正文，改成展示设定条目数，避免出现「0 章 0 卷」
    const meta = [
      LENGTH_LABELS[t.lengthType] || '长篇',
      t.genre,
      chapterCount ? `${chapterCount} 章 · ${volumeCount} 卷` : `${worldCount} 条设定`
    ].join(' · ');
    return `
      <div class="guide-tpl">
        <h3>${h(t.name)}</h3>
        <div class="meta">${h(meta)}</div>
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
  const charNames = tpl.characters.map((c) => c.name);
  const charRows =
    charNames.slice(0, 12).map((n) => `<li>${h(n)}</li>`).join('') +
    (charNames.length > 12 ? `<li class="hint">…等 ${charNames.length} 位</li>` : '');
  const outlineRows = tpl.outlines
    .map((o) => {
      const titles = o.nodes.slice(0, 6).map((n) => n.title).join(' → ');
      const more = o.nodes.length > 6 ? ` …等 ${o.nodes.length} 个节点` : '';
      return `<li><b>${h(o.title)}</b>（${o.nodes.length} 个节点）<br/><span class="hint">${h(titles)}${h(more)}</span></li>`;
    })
    .join('');
  const volumeRows = tpl.volumes
    .map((v) => `<li>${h(v.title)}：第 ${v.chapters.join('、')} 章</li>`)
    .join('');
  // 世界设定条目太多时不逐条列举，只给分类统计
  const world = tpl.world || [];
  const byCat = {};
  world.forEach((w) => {
    byCat[w.category || '其他'] = (byCat[w.category || '其他'] || 0) + 1;
  });
  const worldRows = Object.entries(byCat)
    .map(([cat, count]) => `<li>${h(cat)}：${count} 条</li>`)
    .join('');
  const { root, close } = openModal({
    title: `模板预览 · ${tpl.name}`,
    wide: true,
    body: `
      <p style="margin-top:0;font-size:13px;color:var(--text-2)">${h(tpl.summary)}</p>
      <div class="guide-preview">
        <div>
          <h4>角色（${tpl.characters.length}）</h4>
          <ul>${charRows}</ul>
        </div>
        <div>
          <h4>大纲</h4>
          <ul>${outlineRows}</ul>
        </div>
        <div>
          <h4>${world.length ? `世界观（${world.length} 条）` : '分卷与章节'}</h4>
          <ul>${world.length ? worldRows : volumeRows || '<li class="hint">纯设定模板，暂无正文</li>'}</ul>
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

    // 世界观：大模板可能有上千条设定，分批走批量接口，避免逐条写入
    const worldEntries = tpl.world || [];
    if (worldEntries.length > 100) toast(`正在导入 ${worldEntries.length} 条设定，请稍候…`);
    for (let i = 0; i < worldEntries.length; i += 300) {
      await api(`/api/projects/${project.id}/world/batch`, 'POST', {
        entries: worldEntries.slice(i, i + 300)
      });
    }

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
    toast(
      (tpl.chapters || []).length
        ? '示例作品已创建，按「大纲 → 写作」的顺序看看效果吧'
        : '设定已导入，可先去「世界观」和「大纲」查看',
      'success'
    );
    await openProject(project.id);
  } catch (e) {
    toast(`创建示例失败：${e.message}`, 'error');
    if (btn) {
      btn.disabled = false;
      btn.textContent = '一键创建';
    }
  }
}
