/* 只读版固定内容：祝福卡与照片标题。
   换照片时：把图片放到 photos/ 下，改成 `XMAS.VIEW.photos['p1'] = 'photos/xxx.jpg'`，
   或直接把 photos 换成 data URL。标题按 p1~p9 顺序写在 captions。 */
window.XMAS = window.XMAS || {};
window.XMAS.VIEW = {
  greeting: {
    title: '爸，生日快乐',
    body: '爸，天冷了记得加衣，饭要按时吃，别总省着。\n生日快乐，我元旦回家。',
    sig: '你的儿子'
  },
  captions: {
    p1: '照片 1',
    p2: '照片 2',
    p3: '照片 3',
    p4: '照片 4',
    p5: '照片 5',
    p6: '照片 6',
    p7: '照片 7',
    p8: '照片 8',
    p9: '照片 9'
  },
  /* 真人照片：p1~p5 已放入，p6~p9 留空则显示内置冬夜画面。
     换图：把 4:5 竖图放进 assets/photos/，改这里对应的路径即可。 */
  photos: {
    p1: 'assets/photos/01.jpg',
    p2: 'assets/photos/02.jpg',
    p3: 'assets/photos/03.jpg',
    p4: 'assets/photos/04.jpg',
    p5: 'assets/photos/05.jpg'
  }
};
