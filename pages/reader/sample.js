// Packaged pages use the same reader, page turns, binding and zoom as a real book.
module.exports = {
  title: '画册设计手册',
  settings: {ratio: '3:4', effect: 'book'},
  background_render: {base_color: '#e4e6df'},
  pages: [
    {sample: 'front', number: '01', title: '画册设计手册', caption: '用四个细节，讲好一个产品的故事。'},
    {sample: 'type', number: '02', title: '一句话，点明主题', caption: '比起“品质卓越”，具体的产品名称和用途更容易让读者记住。'},
    {sample: 'colors', number: '03', title: '三种颜色，分清主次', caption: '用松绿压住标题，米白托起正文。只在希望读者停下来的地方添一点陶土色。'},
    {sample: 'detail', number: '04', title: '给细节一个特写', caption: '把镜头移近，让倒角、切口和表面纹理自己说明加工细节。'},
    {sample: 'grid', number: '05', title: '让同类产品排成一行', caption: '用相同的底色、视角和标注位置，读者一眼就能比较三种零件的外形。'},
    {sample: 'back', number: '06', title: '从第一页开始', caption: '翻回封面，看看你最先注意到的是哪句话、哪种颜色。'},
  ],
};
