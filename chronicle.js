// 芒果醬樂團沿革與作品發行大事記模組（ES Module）
// 單向依賴：僅 import utils.js
import { escapeHtml } from './utils.js';

// #region chronicle-data
export const BAND_CHRONICLE_YEARS = [
  {
    year: '2026',
    headline: '3/22 大港「南霸天」主舞台・6/30〈團長〉MV・11/11 首登北美洲溫哥華',
    summary: '1/21〈敢有人愛我〉獲街聲年度十大單曲；3/22 圓夢登上大港「南霸天」主舞台；6/30 推出〈團長〉重錄版 MV；7 月《心跳保衛戰》首赴港澳專場；11/11 首登北美洲溫哥華；12/31 Legacy 跨年專場【再見小肉舖】雙場秒殺，預告 2027 新專輯。',
    items: [
      { date: '12/31', cat: 'milestone', tag: '里程碑', title: 'Legacy Taipei【再見小肉舖】歲末沒有烤肉趴（蛤）雙場跨年專場', note: '黑鮪魚大腹場（19:30）／A5 和牛場（23:00）雙場秒殺完售——不是 Say Goodbye，而是與 2019–2022 創作基地「小肉舖」再次相見', src: 'https://www.instagram.com/p/DfloYdqIKJ-/' },
      { date: '12/03', cat: 'milestone', tag: '里程碑', title: '官方預告 2027 年新專輯', note: '2026 年無新單曲／專輯（僅〈團長〉重錄版 MV），官方貼文預告明年新專輯', src: 'https://www.instagram.com/p/Dge3YI0IFGL/' },
      { date: '11/11', cat: 'milestone', tag: '里程碑', title: '首次登陸北美洲！加拿大溫哥華《Jade Music Festival》', note: '橫跨 9,600 公里解鎖北美洲演出里程碑', src: 'https://www.instagram.com/p/DfmN6RuoCgp/' },
      { date: '07/06', cat: 'milestone', tag: '里程碑', title: '《心跳保衛戰〈搶救你個心〉》首度移師香港、澳門專場', note: '首度將完整專場編制帶往香港 TIDES 與澳門銀河', src: 'https://www.instagram.com/p/DaeoZu3EVI-/' },
      { date: '06/30', cat: 'mv', tag: 'MV', title: '〈團長 Meliodas〉Official MV（2026 重錄版）', note: '首專曲目重錄人聲新版本，呼應歌詞「六月三十日」上架', src: 'https://www.youtube.com/watch?v=_PAbZ6OZenY' },
      { date: '05/06', cat: 'release', tag: 'KTV', title: '〈夏夜晚風〉〈抱歉〉〈風〉三首同步上架各大 KTV', note: '', src: 'https://www.instagram.com/p/DX_jyQNE4GW/' },
      { date: '04/06', cat: 'milestone', tag: '里程碑', title: '成團九週年', note: '雙北大縱走快閃慶生', src: 'https://www.instagram.com/p/DW08jg5k9TB/' },
      { date: '03/22', cat: 'milestone', tag: '里程碑', title: '大港開唱「南霸天」主舞台首登', note: '圓夢登南霸天，戴彩色假髮兌現變身承諾', src: 'https://www.instagram.com/p/DWLrYa-kY6F/' },
      { date: '01/27', cat: 'milestone', tag: '合作', title: '受邀擔任「友善遊戲頒獎典禮」友善大使', note: '', src: 'https://www.instagram.com/reel/DUCuFoRkWol/' },
      { date: '01/21', cat: 'award', tag: '獎項', title: '第 3 屆街聲年度音樂趨勢大獎・年度十大單曲〈敢有人愛我〉', note: '官方 IG 1/22 發文致謝', src: 'https://www.instagram.com/reel/DTz0DayEjkQ/' }
    ]
  },
  {
    year: '2025',
    headline: '《亞洲大富翁》17 站巡演・高雄巨蛋首演・〈早安〉〈風〉發行',
    summary: '1/15〈我喜歡你〉獲第 2 屆街聲年度二十大單曲；展開 17 站亞洲巡演（4/25 東京完售）；4/19 KKBOX 風雲榜高雄巨蛋首演；陸續發行〈早安〉〈愛我別走〉〈風〉；12/13 首登新北耶誕城。',
    items: [
      { date: '12/13', cat: 'milestone', tag: '里程碑', title: '首登新北歡樂耶誕城巨星舞台', note: '「終於站上了這個舞台」', src: 'https://www.instagram.com/reel/DSNUEcnkgDh/' },
      { date: '11/18', cat: 'mv', tag: 'MV', title: '〈風〉第二支 MV 釋出', note: '', src: 'https://www.instagram.com/reel/DRMUHe1Epe-/' },
      { date: '10/31', cat: 'release', tag: '單曲', title: '〈風 Collapse〉全串流上架', note: '', src: 'https://www.instagram.com/p/DR4RLWBkjRs/' },
      { date: '10/30', cat: 'mv', tag: 'MV', title: '〈風 Collapse〉MV YouTube 搶先上架', note: '手寫歌詞視覺，製作約半年', src: 'https://www.instagram.com/reel/DQT9ZyEEmmt/' },
      { date: '10/17', cat: 'release', tag: '單曲', title: '〈愛我別走〉數位上架（滾石撞樂隊 2）', note: '翻唱張震嶽，10/18 浪人祭首唱', src: 'https://www.instagram.com/reel/DP5WqC5CJma/' },
      { date: '08/23', cat: 'milestone', tag: '里程碑', title: 'Park Park Carnival 叭叭舞台壓軸', note: '感言：壓軸與大團是「追尋的光」', src: '' },
      { date: '06/20', cat: 'milestone', tag: '里程碑', title: '《亞洲大富翁》17 站巡迴圓滿完成', note: '', src: 'https://www.instagram.com/p/DLHYjwcTAE5/' },
      { date: '05/15', cat: 'release', tag: 'KTV', title: '〈再見電影院〉上架各大 KTV', note: '繼〈小紫〉〈我喜歡你〉〈愛河〉後再添 KTV 點播曲', src: 'https://www.instagram.com/p/DJrUw6_T3oK/' },
      { date: '04/25', cat: 'milestone', tag: '里程碑', title: '東京專場完售（亞洲大富翁海外站）', note: '', src: 'https://www.instagram.com/p/DI3EndQzbcb/' },
      { date: '04/19', cat: 'milestone', tag: '里程碑', title: '第 20 屆 KKBOX 風雲榜・高雄巨蛋首演', note: '', src: 'https://www.instagram.com/p/DIomTeHTcWN/' },
      { date: '04/06', cat: 'release', tag: '單曲', title: '〈早安〉全串流正式上架', note: '成團八週年生日發行', src: 'https://music-tw.line.me/album/7660326' },
      { date: '03/21', cat: 'release', tag: '單曲', title: '〈早安 WAKE UP!!〉Unplugged 版先行上線', note: '亞巡啟程日於 StreetVoice 上線', src: 'https://www.instagram.com/reel/DHdFMhETrGZ/' },
      { date: '02/22', cat: 'milestone', tag: '里程碑', title: '首次新加坡演出（CLANG 克浪！音樂節）', note: '首度赴星演出，3 月亞巡新加坡站亦創首日完售', src: 'https://www.instagram.com/p/DGYL-kkzUus/' },
      { date: '02/20', cat: 'milestone', tag: '里程碑', title: '宣布《亞洲大富翁》17 站亞洲巡迴', note: '台灣 6 場 2/24 光速秒殺', src: 'https://www.instagram.com/p/DGU7CLszXsr/' },
      { date: '01/15', cat: 'award', tag: '獎項', title: '第 2 屆街聲年度音樂趨勢大獎・年度二十大單曲〈我喜歡你〉', note: '於 Legacy TERA 頒獎', src: 'https://ysolife.com/streetvoice-award-2025/' },
      { date: '01/12', cat: 'milestone', tag: '里程碑', title: '首次簽唱會（Legacy Taipei）', note: '《核核核 B-Side》EP 實體 2,000 張當日完售', src: 'https://www.instagram.com/reel/DEuDWZkTo4O/' },
      { date: '01/11', cat: 'mv', tag: 'MV', title: '〈月亮 Tengil aku〉Acoustic 歌詞版 MV', note: '收錄於 EP 的 Acoustic 版本影像', src: 'https://www.youtube.com/watch?v=-4Uxffegg4o' }
    ]
  },
  {
    year: '2024',
    headline: '1/6 Zepp 兩千人專場・8/25 首登台北小巨蛋・12/30 首張 EP《核核核》',
    summary: '1/6 Zepp New Taipei 兩千人年度大秀完售；3/30 首次擔綱大港海龍王壓軸；8/25《超犀利趴 13》首踏台北小巨蛋；10/26 首登搖滾台中主舞台；年底發行首張 EP《核核核 B-Side》。',
    items: [
      { date: '12/30', cat: 'release', tag: 'EP', title: '首張 EP《核核核 B-Side》發行', note: '收錄 7 首（月亮／敢有人愛我／飛去長灘島＋伴奏版＋Acoustic）', src: 'https://www.instagram.com/p/DEOlIOmTLIB/' },
      { date: '12/24', cat: 'release', tag: '單曲/MV', title: '〈飛去長灘島 aka 馬上買機票〉上架＋MV', note: '串流 00:00、MV 20:00 給樂 YouTube 首播', src: 'https://www.instagram.com/reel/DD_LYZWTkKu/' },
      { date: '12/12', cat: 'milestone', tag: '合作', title: '攜手 MOJOIN 推出改編漫畫《愛的Ａ面》與小說《小紫》', note: '以〈再見電影院〉〈我喜歡你〉〈小紫〉三首歌為靈感跨界創作', src: 'https://www.instagram.com/p/DDekLniTvt7/' },
      { date: '12/10', cat: 'mv', tag: 'MV', title: '〈我喜歡你〉漫畫版 MV（MOJOIN 合作）', note: '與 MOJOIN 合作推出漫畫視覺版 MV', src: 'https://www.youtube.com/watch?v=0ZovJQwB8l0' },
      { date: '11/11', cat: 'mv', tag: 'MV', title: '〈敢有人愛我 Hanabi〉歌詞版 MV', note: '與單曲同日光棍節發布', src: 'https://www.youtube.com/watch?v=ra6FtwuNMVU' },
      { date: '11/11', cat: 'release', tag: '單曲', title: '〈敢有人愛我 Hanabi〉串流上架', note: 'EP 先行單曲，光棍節 00:00 上架', src: 'https://www.instagram.com/reel/DCMIq9fykJG/' },
      { date: '10/26', cat: 'milestone', tag: '里程碑', title: '首登搖滾台中主舞台（能量舞台／圓滿戶外劇場）', note: '', src: 'https://www.instagram.com/p/DBlyKmnzqh5/' },
      { date: '09/17', cat: 'mv', tag: 'MV', title: '〈月亮 Tengil aku〉歌詞版 MV', note: '與單曲同日中秋發布', src: 'https://www.youtube.com/watch?v=Zy6HieZgCFM' },
      { date: '09/17', cat: 'release', tag: '單曲', title: '〈月亮 Tengil aku〉串流上架', note: 'EP 先行單曲，中秋節 00:00 上架、台東錄音', src: 'https://www.instagram.com/reel/C_2nfwgSZay/' },
      { date: '08/25', cat: 'milestone', tag: '里程碑', title: '首登台北小巨蛋（超犀利趴 13 SUPER STAGE）', note: '「小巨蛋首演，達陣！」', src: 'https://www.instagram.com/p/C_ImfgAP3pn/' },
      { date: '07/18', cat: 'mv', tag: 'MV', title: '〈我不想工作 aka 我會中樂透〉Official MV', note: '與哈哈台合作拍攝', src: 'https://www.instagram.com/reel/C9cUveUP54L/' },
      { date: '03/30', cat: 'milestone', tag: '里程碑', title: '大港開唱海龍王舞台首次壓軸', note: '', src: 'https://www.instagram.com/p/C5Lv7jkvVli/' },
      { date: '03/01', cat: 'release', tag: '合作', title: '〈超級大麥克 aka 無敵蘋果派〉麥當勞合作曲', note: '麥當勞「2024 全民麥克瘋」活動歌，StreetVoice 限定完整版', src: 'https://www.instagram.com/reel/C39mQRAvKS2/' },
      { date: '01/25', cat: 'mv', tag: 'MV', title: '〈再見電影院〉Live MV 上架', note: 'Zepp 演唱會實錄拍攝', src: 'https://www.youtube.com/watch?v=0jWzr6M8Ero' },
      { date: '01/06', cat: 'milestone', tag: '里程碑', title: 'Zepp New Taipei 年度大秀完售', note: '自辦專場 2,200 人完售，「史無前例的巨大」', src: '' }
    ]
  },
  {
    year: '2023',
    headline: '4/1 初登大港開唱・5/16 入圍金曲最佳新人・12/21 二專《心跳保衛戰》',
    summary: '4/1 初登大港海龍王，隔天台灣祭升上南方主舞台（「從 60 人到 6000 人」）；入圍第 34 屆金曲獎最佳新人；7/23 首登超犀利趴；12/21 發行第二張專輯《心跳保衛戰》。',
    items: [
      { date: '12/25', cat: 'mv', tag: 'MV', title: '〈我喜歡你 I\'m Into You〉Official MV', note: '給樂 YouTube 20:00 首映', src: 'https://www.instagram.com/reel/C1PCRdCPgv8/' },
      { date: '12/21', cat: 'release', tag: '專輯', title: '第二張專輯《心跳保衛戰》數位發行', note: '收錄 11 首作品', src: 'https://blow.streetvoice.com/71477/' },
      { date: '12/03', cat: 'milestone', tag: '里程碑', title: '台北簡單生活節・雲舞台', note: '', src: '' },
      { date: '11/25', cat: 'milestone', tag: '里程碑', title: '火球祭・火舞台初登', note: '', src: '' },
      { date: '11/20', cat: 'mv', tag: 'MV', title: '〈阿基里斯（All ICE 8-bit Remix）〉MV', note: 'YouTube 首播，收錄於二專', src: 'https://www.instagram.com/reel/Cz3mcI_vNWc/' },
      { date: '10/28', cat: 'mv', tag: 'MV', title: '〈再見電影院 sayounara〉Acoustic Version 影像', note: '官方 IG 11/4 發布', src: 'https://www.instagram.com/reel/CzOS2RpPdeC/' },
      { date: '10/26', cat: 'release', tag: '單曲', title: '〈再見電影院 sayounara〉串流上架', note: '二專先行單曲，10/15 浪人祭首唱', src: 'https://www.instagram.com/reel/Cyay4GbPKB-/' },
      { date: '09/22', cat: 'release', tag: '單曲', title: '〈飛吧萊特 Light〉串流上架', note: '二專先行單曲', src: 'https://www.instagram.com/reel/Cxfkmr1v5E2/' },
      { date: '09/09', cat: 'milestone', tag: '里程碑', title: '首次香港專場', note: '', src: '' },
      { date: '09/08', cat: 'mv', tag: 'MV/合輯', title: '〈九彎十八拐〉MV 上架', note: '收錄《玫瑰憑證 2》合輯（9/26 串流上架）', src: 'https://www.youtube.com/watch?v=xX1FYlFEANs' },
      { date: '07/23', cat: 'milestone', tag: '里程碑', title: '首登《超犀利趴 12》', note: '', src: '' },
      { date: '07/13', cat: 'release', tag: '單曲', title: '〈停下來〉串流上架', note: '二專先行單曲', src: 'https://www.instagram.com/reel/CuowKL3vZQA/' },
      { date: '07/01', cat: 'award', tag: '獎項', title: '出席第 34 屆金曲獎頒獎典禮（台北小巨蛋）', note: '首踏金曲紅毯與小巨蛋典禮現場', src: 'https://www.instagram.com/p/CuMrdlOv2BZ/' },
      { date: '06/09', cat: 'milestone', tag: '里程碑', title: '首次中國巡演啟程（廣州站）', note: '2023 中國巡演 6 站起點', src: '' },
      { date: '05/20', cat: 'milestone', tag: '聯名', title: '首度食品聯名！芒果醬 × 好丘 × 街聲「芒果太郎厚醬貝果」開賣', note: '以〈芒太郎〉為靈感研發專屬厚醬貝果', src: 'https://www.instagram.com/p/CsYjM8MPsxW/' },
      { date: '05/16', cat: 'award', tag: '獎項', title: '入圍第 34 屆金曲獎「最佳新人獎」', note: '以《新・寶島少年？》入圍，官方 IG 感性稱「奇蹟入圍」', src: 'https://www.instagram.com/p/CsVl8dWv7ZE/' },
      { date: '04/18', cat: 'mv', tag: 'MV', title: '〈讓我照顧妳〉feat. 莊鵑瑛（小球）Official MV', note: '官方 YouTube 首播', src: 'https://www.instagram.com/p/CrKqplPvAIm/' },
      { date: '04/02', cat: 'milestone', tag: '里程碑', title: '台灣祭升上南方主舞台', note: '從春漾小舞台 60 人到主舞台 6,000 人', src: 'https://www.instagram.com/p/CqneLutve5v/' },
      { date: '04/01', cat: 'milestone', tag: '里程碑', title: '首登大港開唱海龍王舞台', note: '「夢寐以求的舞台」', src: 'https://www.instagram.com/p/CqfybaKvcK2/' },
      { date: '03/27', cat: 'mv', tag: 'MV', title: '〈愛河 LOVE RIVER〉Official MV', note: '給樂官方 YouTube 首播', src: 'https://www.instagram.com/reel/CqSes-6pCyr/' },
      { date: '02/27', cat: 'release', tag: '單曲', title: '〈胖起來〉溫妮 x 芒果醬 合作單曲', note: '', src: 'https://www.kkbox.com/tw/tc/artist/-sSfgck3lhBTwzeeQp/albums' }
    ]
  },
  {
    year: '2022',
    headline: '6/30 首張專輯發行・8/12 Legacy 千人專場・10/10 首登音樂祭主舞台',
    summary: '4/20 簽約給樂音樂、6/30 發行《新・寶島少年？》，7 月萬隆 21 漫畫店連演九天完售；8/12 Legacy Taipei 首場千人專場完售；10/10 登上浪人祭鯤鯓主舞台，10/23 初登搖滾台中。',
    items: [
      { date: '11/06', cat: 'milestone', tag: '里程碑', title: '《冬之胖子》不插電小巡迴完售宣布', note: '三分鐘秒殺後再加場', src: 'https://www.instagram.com/p/Ckpci5iveVi/' },
      { date: '10/23', cat: 'milestone', tag: '里程碑', title: '初登搖滾台中（跳躍舞台）', note: '', src: 'https://www.instagram.com/p/CkGbFJRvHjF/' },
      { date: '10/10', cat: 'milestone', tag: '里程碑', title: '浪人祭鯤鯓舞台——首登音樂祭主舞台', note: '「終於！站上了音樂祭的主舞台」；首專同日宣布完售', src: 'https://www.instagram.com/p/CjiBGotvx2K/' },
      { date: '10/06', cat: 'milestone', tag: '里程碑', title: '大團誕生開發場 8 登台', note: 'Legacy Taipei，自述重要里程碑', src: 'https://www.instagram.com/p/CjdU1AAPP7m/' },
      { date: '08/31', cat: 'mv', tag: 'MV', title: '〈向前 Farewell〉台北專場回顧 MV', note: '專場現場影像剪輯', src: 'https://www.instagram.com/reel/Ch7UQsMPM4o/' },
      { date: '08/28', cat: 'milestone', tag: '里程碑', title: '告別第一間地下工作室「小肉舖」（2019–2022）', note: '加入給樂音樂前所有作品皆誕生於此，租約到期後轉戰給樂音樂', src: 'https://www.instagram.com/p/ChzG8fZvlsj/' },
      { date: '08/12', cat: 'milestone', tag: '里程碑', title: 'Legacy Taipei 發片大專場', note: '成團五年首場千人專場，嘉賓小球', src: 'https://www.instagram.com/p/ChbUrdmPXiy/' },
      { date: '07/28', cat: 'milestone', tag: '里程碑', title: 'Legacy Taipei 首場千人專場 1,100 張完售', note: '', src: 'https://www.instagram.com/p/Cgjh7FuPKXc/' },
      { date: '07/02', cat: 'milestone', tag: '里程碑', title: '萬隆 21 漫畫店連續九天小專場', note: '7/2–7/10 九場全數完售', src: 'https://www.instagram.com/p/Cfd-EiHPtJO/' },
      { date: '06/30', cat: 'release', tag: '專輯', title: '首張專輯《新・寶島少年？》發行', note: '11 首，製作人林易祺；入圍第 34 屆金曲最佳新人', src: 'https://www.instagram.com/p/CfYrR_zvXJS/' },
      { date: '06/01', cat: 'mv', tag: 'MV', title: '〈小紫 aka 給我錢〉Official MV 上架', note: '募資置入彩蛋企劃', src: 'https://www.instagram.com/p/CeJTEXPvomw/' },
      { date: '05/11', cat: 'milestone', tag: '里程碑', title: '首專募資不到一週達標 30 萬', note: '公布彩蛋〈心〉合作女聲小球莊鵑瑛', src: 'https://www.instagram.com/p/Cdaky8DPYjf/' },
      { date: '05/04', cat: 'milestone', tag: '里程碑', title: '首專 FlyingV 募資啟動', note: '', src: 'https://www.instagram.com/p/CdKZnGtP8Sm/' },
      { date: '04/29', cat: 'release', tag: '單曲/MV', title: '〈芒太郎〉串流上架＋MV', note: '第 39 屆政大金旋獎主題曲', src: 'https://www.instagram.com/tv/Cc7J5rHl_bs/' },
      { date: '04/20', cat: 'milestone', tag: '里程碑', title: '正式簽約加入「給樂音樂」', note: '', src: 'https://www.instagram.com/p/CckyCwWP9je/' }
    ]
  },
  {
    year: '2021',
    headline: '4/2 首登墾丁台灣祭春漾小舞台・7/17 成立芒果醬工作室',
    summary: '2 月四首歌同上街聲週榜；4/2 初登墾丁台灣祭「春漾舞台」（台下約 60 人）；6 月發表〈長夜〉Demo；7/17 成立「芒果醬工作室」籌備首張專輯；10 月站上政大金旋獎決賽舞台。',
    items: [
      { date: '10/24', cat: 'milestone', tag: '里程碑', title: '第 38 屆政大金旋獎決賽舞台（Zepp New Taipei）', note: '疫情閉門直播，佐治嚮往已久的舞台', src: 'https://www.instagram.com/p/CVYTVqVv-VS/' },
      { date: '08/16', cat: 'milestone', tag: '出版', title: '主唱郭佐治首本詩集《冬之胖子》出版預購', note: '收錄樂團歌詞與團員推薦專文，亦為 2022《冬之胖子》全台巡迴原點', src: 'https://www.instagram.com/p/CSowDz2BdEj/' },
      { date: '07/31', cat: 'milestone', tag: '里程碑', title: '北藝畢製「壞蛋九層塔」改線上演出', note: 'PIPE 完售 250 張因疫情取消改線上，〈小紫〉影像首播', src: 'https://www.instagram.com/tv/CSBBQZzHhCm/' },
      { date: '07/17', cat: 'milestone', tag: '里程碑', title: '成立「芒果醬工作室」（開公司）', note: '正式籌備首張專輯', src: 'https://www.instagram.com/p/CRbhgEZqk9S/' },
      { date: '06/11', cat: 'mv', tag: 'Demo', title: '〈長夜〉Demo 發布', note: '獻給防疫前線人員，後收錄二專正式版', src: 'https://www.instagram.com/tv/CP-kLHbHUkv/' },
      { date: '04/02', cat: 'milestone', tag: '里程碑', title: '首登墾丁台灣祭春漾舞台', note: '小舞台第一團，台下約 60 人', src: 'https://www.instagram.com/p/CNRz-YXHMqt/' },
      { date: '02/01', cat: 'award', tag: '獎項', title: '四首歌同時登上 StreetVoice 街聲週榜', note: '抱歉 #15、陳小魚 #27、夏夜晚風 #33、Bitter Sweet #48', src: 'https://www.instagram.com/p/CKxn15Sn4x3/' },
      { date: '01/25', cat: 'mv', tag: 'Demo/MV', title: '〈抱歉〉Demo MV 上架', note: '三位女主角企劃倒數宣傳', src: 'https://www.instagram.com/tv/CKfsRaKnrqN/' },
      { date: '01/06', cat: 'award', tag: '里程碑', title: '〈夏夜晚風〉與〈陳小魚〉點閱陸續破萬', note: '1/6〈夏夜晚風〉破萬、1/10〈陳小魚〉破萬', src: 'https://www.instagram.com/p/CJtGL6yhvEL/' }
    ]
  },
  {
    year: '2020',
    headline: '哈哈台街訪契機・自製〈阿基里斯〉Demo MV 破圈',
    summary: '寒假因北藝大哈哈台街訪契機，自製首支 Demo MV〈阿基里斯〉上架 YouTube 打開知名度；同年陸續推出〈Bitter Sweet〉〈夏夜晚風〉〈陳小魚〉Demo 累積人氣。',
    items: [
      { date: '11/30', cat: 'mv', tag: 'Demo/MV', title: '〈陳小魚〉Demo MV 上架', note: '2021 年 1 月點閱破萬', src: 'https://www.instagram.com/tv/CIPqgDMBJ6v/' },
      { date: '09/08', cat: 'mv', tag: 'Demo', title: '〈夏夜晚風〉Demo 上架', note: '', src: 'https://www.instagram.com/tv/CE6CnLhhWtG/' },
      { date: '08/02', cat: 'mv', tag: 'Demo', title: '〈停下來〉自辦電玩比賽主題曲 Demo 發布', note: '後重新製作收錄於二專《心跳保衛戰》', src: 'https://www.instagram.com/tv/CDZAJ7spDxy/' },
      { date: '06/30', cat: 'mv', tag: 'Demo/MV', title: '〈團長〉Demo MV（七大罪插畫動畫版）', note: '後收錄首專，2026 年同日推出重錄版 Official MV', src: 'https://www.youtube.com/watch?v=dWghL3qlpy0' },
      { date: '05/31', cat: 'mv', tag: 'Demo', title: '〈Bitter Sweet〉Full Band ver. Demo 首播', note: '', src: 'https://www.instagram.com/tv/CA4maV2l5nl/' },
      { date: '03/14', cat: 'mv', tag: 'Demo/MV', title: '〈阿基里斯〉初版 Demo MV 上架', note: '樂團以 3/14 為週年日；官方 IG 第一篇於 3/15 發布', src: 'https://www.instagram.com/tv/B9yKdV2pnrb/' }
    ]
  },
  {
    year: '2019',
    headline: '10/6 首登音樂祭《巨獸搖滾 9.0》',
    summary: '以 Full Band 編制首度受邀登上音樂祭舞台；同年主唱與團長入讀北藝大 IMPACT 音樂學程，開啟獨立創作與影像企劃階段。',
    items: [
      { date: '10/06', cat: 'milestone', tag: '里程碑', title: '受邀末屆《巨獸搖滾 9.0》首登音樂祭', note: 'Full Band 編制首次公開登台', src: '' }
    ]
  },
  {
    year: '2018',
    headline: '淡江畢業歌〈青春〉・逐步轉型 Full Band 編制',
    summary: '成團滿一週年，〈青春〉獲選淡江大學 107 級畢業歌並推出 MV；樂團由不插電編制開始學習電吉他與爵士鼓，打磨現場默契。',
    items: [
      { date: '06/11', cat: 'mv', tag: 'MV', title: '〈青春〉MV 上架', note: '淡江畢聯會頻道發布', src: 'https://www.youtube.com/watch?v=qUTxEM7pzGA' },
      { date: '03/26', cat: 'release', tag: '發行', title: '〈青春〉獲選淡江大學 107 級畢業歌', note: '淡江時報報導票選揭曉', src: 'https://tkutimes.az.tku.edu.tw/fpdf/48011.pdf' },
      { date: '2018', cat: 'milestone', tag: '里程碑', title: '〈Bitter Sweet〉擔任第 30 屆淡江金韶獎主題曲', note: '早期代表作，後收錄於首張專輯', src: 'https://www.youtube.com/watch?v=0yBL1WWc89c' }
    ]
  },
  {
    year: '2017',
    headline: '4/6 長灘島畢旅成團・8/3 公館小河岸首場售票演出',
    summary: '淡江吉他社四人於畢旅最後一天定名 Mango Jump 芒果醬；5 月獲第 29 屆金韶獎創作組第三名，8/3 於公館小河岸舉辦第一場售票演唱會（不插電編制時期）。',
    items: [
      { date: '08/03', cat: 'milestone', tag: '里程碑', title: '公館小河岸第一場售票演唱會', note: '不插電編制，完整演出 8 首原創（《冬之胖子》P.152）', src: '' },
      { date: '05', cat: 'award', tag: '獎項', title: '第 29 屆淡江金韶獎創作組第三名〈抱歉〉', note: '成團後首個校園創作比賽獎項', src: 'https://ncusec.ncu.edu.tw/news/press_content.php?P_ID=25626' },
      { date: '04/06', cat: 'milestone', tag: '里程碑', title: '成團定名 Mango Jump／芒果醬', note: '淡江吉他社長灘島畢業旅行最後一天正式定名', src: 'https://www.instagram.com/p/CcAwICohn90/' }
    ]
  }
];
// #endregion chronicle-data

// #region chronicle-render
let currentFilter = 'all'; // 'all' | 'music' | 'award' | 'milestone'
const openYears = new Set();

function matchesFilter(item, filter) {
  if (filter === 'all') return true;
  if (filter === 'music') return item.cat === 'release' || item.cat === 'mv';
  return item.cat === filter;
}

export function renderBandChronicle() {
  const filterBar = document.getElementById('chronicle-filter-bar');
  const listEl = document.getElementById('band-chronicle-timeline');
  if (!listEl) return;

  const allItems = BAND_CHRONICLE_YEARS.flatMap(y => y.items);
  const cntAll = allItems.length;
  const cntMusic = allItems.filter(i => matchesFilter(i, 'music')).length;
  const cntAward = allItems.filter(i => matchesFilter(i, 'award')).length;
  const cntMile = allItems.filter(i => matchesFilter(i, 'milestone')).length;

  const allOpen = BAND_CHRONICLE_YEARS.every(y => {
    const sub = y.items.filter(i => matchesFilter(i, currentFilter));
    return !sub.length || openYears.has(y.year);
  });

  if (filterBar) {
    filterBar.innerHTML = `
      <div class="hwc-filter-pills" role="tablist" aria-label="樂團大事記分類篩選">
        <button type="button" class="hwc-fpill${currentFilter === 'all' ? ' active' : ''}" onclick="setChronicleFilter('all')">全部 (${cntAll})</button>
        <button type="button" class="hwc-fpill${currentFilter === 'music' ? ' active' : ''}" onclick="setChronicleFilter('music')">作品・MV (${cntMusic})</button>
        <button type="button" class="hwc-fpill${currentFilter === 'award' ? ' active' : ''}" onclick="setChronicleFilter('award')">獎項 (${cntAward})</button>
        <button type="button" class="hwc-fpill${currentFilter === 'milestone' ? ' active' : ''}" onclick="setChronicleFilter('milestone')">里程碑 (${cntMile})</button>
      </div>
      <button type="button" class="hwc-expand-all-btn" onclick="toggleAllChronicleYears()">${allOpen ? '全部收合 ▴' : '全部展開 ▾'}</button>
    `;
  }

  listEl.innerHTML = BAND_CHRONICLE_YEARS.map(y => {
    const filtered = y.items.filter(i => matchesFilter(i, currentFilter));
    if (currentFilter !== 'all' && !filtered.length) return '';

    const isOpen = openYears.has(y.year);
    const detailRows = filtered.map(it => {
      const srcLink = it.src
        ? `<a class="hwc-detail-src" href="${encodeURI(it.src)}" target="_blank" rel="noopener noreferrer">來源 ↗</a>`
        : '';
      return `
        <li class="hwc-detail-row">
          <span class="hwc-detail-date">${escapeHtml(it.date)}</span>
          <span class="hwc-tag cat-${escapeHtml(it.cat)}">${escapeHtml(it.tag)}</span>
          <div class="hwc-detail-main">
            <span class="hwc-detail-title">${escapeHtml(it.title)}</span>${it.note ? `<span class="hwc-detail-note"> — ${escapeHtml(it.note)}</span>` : ''}
            ${srcLink}
          </div>
        </li>`;
    }).join('');

    const expandLabel = isOpen
      ? `收合 ${y.year} 大事記 ▴`
      : `展開 ${y.year} 大事記（${filtered.length}）▾`;

    return `
      <li class="hwc-item${isOpen ? ' is-open' : ''}">
        <button type="button" class="hwc-year" onclick="jumpToChronicleYear('${y.year}')" title="查看 ${y.year} 年全部詳細場次">${y.year} ↗</button>
        <div class="hwc-body">
          <div class="hwc-body-head">
            <strong>${escapeHtml(y.headline)}</strong>
          </div>
          <p>${escapeHtml(y.summary)}</p>
          ${filtered.length ? `
            <button type="button" class="hwc-year-expand-btn" onclick="toggleChronicleYear('${y.year}')" aria-expanded="${isOpen ? 'true' : 'false'}">${expandLabel}</button>
            <ul class="hwc-detail-list" style="display:${isOpen ? 'flex' : 'none'};">${detailRows}</ul>
          ` : ''}
        </div>
      </li>`;
  }).join('');
}

export function toggleChronicleYear(year) {
  const y = String(year);
  if (openYears.has(y)) openYears.delete(y);
  else openYears.add(y);
  renderBandChronicle();
}

export function setChronicleFilter(filter) {
  currentFilter = filter || 'all';
  if (currentFilter === 'all') {
    openYears.clear();
  } else {
    openYears.clear();
    BAND_CHRONICLE_YEARS.forEach(y => {
      if (y.items.some(i => matchesFilter(i, currentFilter))) openYears.add(y.year);
    });
  }
  renderBandChronicle();
}

export function toggleAllChronicleYears() {
  const visibleYears = BAND_CHRONICLE_YEARS
    .filter(y => y.items.some(i => matchesFilter(i, currentFilter)))
    .map(y => y.year);
  const allOpen = visibleYears.every(y => openYears.has(y));
  if (allOpen) openYears.clear();
  else visibleYears.forEach(y => openYears.add(y));
  renderBandChronicle();
}
// #endregion chronicle-render
