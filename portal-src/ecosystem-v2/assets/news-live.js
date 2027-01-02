/* RONA Post — owner-approved Claude newspaper design, read-only authorized news feed. */
(()=> {
'use strict';
const D=document, C=D.querySelector('#C,#V'), role=D.body.dataset.role;
if(!C||!['admin','client','agent'].includes(role))return;
const T=(ru,en,zh)=>({ru,en,zh}[window.RONA_LANG?.lang]||ru),
  E=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x])),
  txt=v=>typeof v==='string'?v.trim():'',
  safeUrl=v=>{try{const u=new URL(txt(v));return /^(http|https):$/.test(u.protocol)&&!u.username&&!u.password?u.href:''}catch{return ''}},
  day=n=>txt(n.source_published_at||n.published_at).slice(0,10),
  restricted=n=>/\bargus\b|аргус/i.test([n.source_name,n.source_url].join(' '));
const NEWS_PLATE='M103.2 2.8L136.9 45.7L105.4 66.8C114.4 72.2 121.6 78.6 126.9 85.9C132.3 93.2 136.5 102.7 139.5 114.3C140.9 119.9 142.3 124 143.7 126.6C144.7 128.3 146.5 130.3 149.2 132.6L158.9 124.3L162.3 127.8L138.6 147.9C133.9 145 130.4 141.8 128.4 138.4C126.9 136.1 124.1 128.4 120.2 115.2C118 108.3 115.3 102.3 111.9 97.4C108.6 92.4 105.1 88.7 101.4 86.2C97.7 83.7 92.7 81.4 86.3 79.3L79.8 83.7L79.8 124.3C85.7 126.3 92 129 98.6 132.6L108.7 123.7L111.8 127.1L86.4 147.9C77.2 143.3 69.2 140 62.4 138.1C55.6 136.2 48.7 135.3 41.8 135.3C33.2 135.3 24.8 136.7 16.8 139.6C12.6 141.1 7.9 143.9 2.7 147.9L0 145.6C6.5 137.3 13 131.3 19.5 127.3C26.1 123.4 34.1 120.8 43.7 119.4L43.7 115C43.7 108.7 42.8 103.6 41.2 99.6C39.6 95.6 36.6 91.4 32.3 87C28 82.6 23.5 79 18.7 76.2C15.6 74.4 11.3 72.7 5.8 70.9L5.8 66.9C11 64.9 17.5 61.4 25.2 56.2L43.7 43.8C43.7 35.4 43.1 29.4 41.9 25.8C40.7 22.2 38.4 19.2 35 16.8C31.6 14.4 27.9 13.2 23.7 13.2C21.1 13.2 18.8 13.6 16.7 14.4C14.6 15.1 12.1 16.6 9 18.8L5.8 16.4C10.8 11.2 15.4 7.7 19.5 5.8C23.6 4 28.6 3 34.6 3C41.3 3 46.9 4.4 51.3 7C55.8 9.7 59.1 13.3 61.3 18C62.6 20.8 63.4 24.8 63.6 30.1ZM90.1 17.3L79.8 24.4L79.8 78.3L118 52.8ZM75.3 27.4L63.6 35.5L63.6 120.1C67.5 120.7 71.4 121.6 75.3 122.8ZM43.7 49.3L21.9 64C26 65.9 29.4 67.9 32.1 69.8C34.8 71.8 38.7 75 43.7 79.6ZM251.8 2C263.1 3.1 272 4.8 278.4 6.8C288 9.9 296.4 14.2 303.7 19.9C310.9 25.5 316.6 32.2 320.7 39.8C324.7 47.5 326.8 55.9 326.8 64.8C326.8 73.2 324.6 81.4 320.3 89.5C316 97.5 308.6 106.6 298.2 116.7C287.7 126.8 277.2 134.5 266.6 139.9C256 145.3 245.6 147.9 235.4 147.9C224.6 147.9 214.1 145.2 203.9 139.8C193.8 134.4 185.9 127 180.4 117.5C174.8 108.1 172.1 97.6 172.1 86.1C172.1 79.6 172.8 73.2 174.1 67.1C175.5 61.1 177.9 54 181.3 46C187.7 42.8 195.3 38.4 203.9 32.8C208.5 29.8 220.2 22.3 239 10.5C242.8 8.2 247.1 5.3 251.8 2ZM244.3 21.4C239.9 21.1 235.5 20.9 231.3 20.8L231.3 78.5C231.3 84.8 230.8 89.1 230 91.6C229.1 94.1 227.6 96.7 225.3 99.3L207.2 116.7C213.4 121.9 219.1 125.6 224.6 127.8C230 130 236.6 131.3 244.3 131.8ZM248.5 47.5C253.2 51.5 257.7 54.4 261.9 56.2C266.1 58 270.6 58.9 275.6 58.9C280.1 58.9 284.4 58 288.2 56.2C292.1 54.4 296.2 51.5 300.5 47.5C296.8 42.6 293.3 39.1 290.1 36.7C284.3 32.5 278 29.2 271.2 26.8C264.5 24.3 256.9 22.7 248.5 21.7ZM211.2 33.6C205.7 37.7 201.7 41.1 199.3 43.9C196.1 47.7 193.5 52.2 191.3 57.5C189.2 62.9 188.1 68.7 188.1 75.1C188.1 88.9 193.4 101.7 204 113.7C207 110.9 208.9 108.1 209.9 105.3C210.8 102.5 211.2 97.1 211.2 89.1ZM248.5 88.2C253.2 83.6 257.5 80.4 261.5 78.6C265.5 76.8 270.1 75.9 275.4 75.9C280.9 75.9 285.9 76.9 290.3 78.8C294.8 80.8 299.5 84.1 304.6 89C306.3 82.5 307.2 76.9 307.2 72.2C307.2 67.8 306.9 64 306.3 60.7C305.7 58.3 304.7 55.3 303 51.8C297.4 56.3 292.4 59.4 288.3 61.1C284.1 62.7 279.5 63.6 274.4 63.6C269.8 63.6 265.6 62.8 261.7 61.3C257.9 59.7 253.5 57 248.5 53ZM248.5 131.8C256.7 131.4 263.4 130 268.6 127.8C276.4 124.5 283.1 119.9 288.9 114.1C294.6 108.3 299.3 101.2 303 93C294 84.5 284.9 80.3 275.5 80.3C270 80.3 264.8 81.7 259.9 84.7C256.2 86.8 252.4 90.3 248.5 95.2ZM462.5 0C473.8 2.8 482.7 6.2 489.1 10.4C497.7 15.9 504.2 22.7 508.6 30.7C513.1 38.7 515.3 47.2 515.3 56.2C515.3 62.6 514.2 69 512.1 75.3C509.9 81.6 506.3 88.6 501.4 96.2C499.6 98.9 491.1 110.5 475.8 130.8C483.6 127.4 491.5 125.7 499.3 125.7C502.7 125.7 505.6 125.9 508 126.4C510.3 126.9 512.2 127.1 513.4 127.1C514.5 127.1 515.5 126.6 516.5 125.6C517.4 124.6 519.5 121 522.7 114.7L527.4 116.6L510.7 147.9C501.8 145 494.5 143.5 488.7 143.5C482.1 143.5 476.7 144.7 472.5 147.3C468.3 149.8 464.2 154.2 460.2 160.5L456.3 158.5C458.5 151.9 462.4 143.6 468.2 133.8C477.6 117.6 484.7 104.3 489.4 93.9C483.4 90 478 87.3 473.1 85.6C468.3 83.9 463.1 83.1 457.6 83.1C453.1 83.1 448.8 83.7 444.8 84.8C440.8 86 436.1 88 430.7 91L430.7 108.2C430.7 118.7 430.1 126.2 429.1 130.7C428 135.2 425.6 139.7 421.8 144.4C418.1 149 413.3 152.9 407.4 156C401.5 159.1 395.4 160.6 389.1 160.6C386.5 160.6 384 160.4 381.6 159.9C380.1 159.6 376.1 158.5 369.3 156.5C362.6 154.5 358.8 153.4 357.9 153.2C356.1 152.9 354.2 152.7 352.1 152.7C349 152.7 346.3 153.2 343.9 154C341.6 154.9 338.8 156.4 335.5 158.6L332.7 156.2C339.4 144.4 348.4 138.5 359.8 138.5C364.4 138.5 370.4 139.3 377.7 140.9C382.2 141.9 385.3 142.4 386.9 142.4C390.4 142.4 393.5 141 396 138.1C398.5 135.3 399.8 131.7 399.8 127.2C399.8 121.5 397.8 116.7 393.9 112.8C390 108.9 385.1 106.9 379.4 106.9C375.7 106.9 371.6 108.5 367.3 111.7L364.6 109.2C367.5 105.6 370.4 102.9 373.2 101.3C376.1 99.7 379.3 98.9 382.9 98.9C385 98.9 387.2 99.3 389.4 100C391.7 100.7 394 101.8 396.4 103.2C395.3 97.5 393.3 93.1 390.5 90C385.7 84.7 379.5 82 372.2 82C369.1 82 366.5 82.4 364.5 83C362.9 83.5 361 84.7 358.6 86.4L356.3 83C359.8 79.4 363 76.9 365.9 75.5C368.8 74.1 372.1 73.4 375.6 73.4C378.6 73.4 381.3 73.9 383.9 74.8C386.4 75.6 389.8 77.5 394.1 80.4C394.1 75.1 393.3 70.9 391.6 67.8C389.8 64.7 386.8 61.9 382.5 59.4C378.2 56.8 374 55.6 369.9 55.6C366.2 55.6 362.4 56.9 358.6 59.5L356.3 56.2C359.2 53 361.9 50.9 364.5 49.7C367.6 48.1 371.1 47.3 374.8 47.3C378 47.3 381 47.7 383.7 48.7C386.4 49.6 389.9 51.5 394.1 54.3L394.1 32.5ZM430.7 52.5C436.8 56.1 442.2 58.6 446.7 60C451.2 61.4 455.9 62.1 460.7 62.1C466.3 62.1 471.5 61.2 476.5 59.5C481.5 57.8 487.3 54.7 493.9 50.2C490.3 40.9 484.1 33.4 475.4 27.7C466.7 22.1 456.9 19.2 446 19.2C441.4 19.2 436.3 20.1 430.7 21.8ZM426.2 23.1L414.3 29.1L414.3 113.1C414.3 122.9 413.3 129.9 411.3 134C409.4 138.2 405.6 142.2 400 146C406.7 145.5 411.6 144.2 414.6 142C419 138.9 422 135.1 423.7 130.6C425.3 126 426.2 118.3 426.2 107.4ZM430.7 85.7C436.4 83 441.3 81.1 445.3 80.1C449.3 79 453.6 78.5 458.2 78.5C464.1 78.5 469.5 79.4 474.6 81.1C479.6 82.8 485.1 85.6 490.9 89.6C492.7 85 494.1 80.6 495 76.4C495.9 72.1 496.4 68.1 496.4 64.3C496.4 61.5 496 58.4 495.3 55C488.2 59.5 482 62.6 477 64.3C472 66 466.7 66.8 461.2 66.8C456.5 66.8 451.8 66.1 447.2 64.8C442.5 63.5 437 61.1 430.7 57.7ZM671.4 0L673.3 4.5C668.7 6.8 665.2 9.1 662.9 11.3C660.7 13.5 659.1 16 658.2 18.8C657.3 21.6 656.8 25.7 656.8 31.2C656.8 32.9 656.9 35.3 656.9 38.2L658.6 111.1C658.7 119.1 659.6 124.4 661.1 126.9C662.2 128.6 663.6 129.5 665.1 129.5C667 129.5 669.9 127.6 673.9 123.8L676.8 127.5L658.6 143L652.5 147.9C647.4 145.5 643.7 142.4 641.6 138.4C639.4 134.4 638.2 128.1 637.9 119.3L600.1 147.9C579.1 134.1 564.8 127.1 557.1 127.1C555.2 127.1 553.6 127.7 552.3 128.9C551.4 129.8 550.9 131 550.9 132.5C550.9 134.2 551.5 136.1 552.7 138.1C554.4 140.8 555.2 142.6 555.2 143.5C555.2 144.7 554.7 145.8 553.8 146.6C552.9 147.5 551.8 147.9 550.5 147.9C548.9 147.9 547.6 147.3 546.6 146C545.1 144.2 544.4 142 544.4 139.2C544.4 136 545.3 132.5 547.1 128.7C548.9 124.8 551.6 120.6 555.1 116C555.8 115 556.4 114.1 557 113.3L571 94.2C561.6 87.1 554.9 80.3 551.1 73.8C547.3 67.3 545.4 60 545.4 52C545.4 42.6 547.8 33.9 552.6 25.9C557.4 17.9 564.6 11.6 574.2 6.9C583.8 2.3 593.7 0 603.8 0C619.4 0 634.4 5.4 648.8 16.2C652.3 12.5 655.7 9.5 659 7.1C662.2 4.7 666.4 2.3 671.4 0ZM623.4 22.7C615.2 18.6 607.1 16.6 598.9 16.6C590.3 16.6 582.1 18.5 574.5 22.3C566.9 26.1 561.2 31 557.4 37C553.6 43.1 551.8 49.2 551.8 55.5C551.8 68.9 559 80.7 573.4 91L606.1 46.4C601.2 43.7 596.8 42.4 592.9 42.4C587.5 42.4 583.1 44.9 579.6 50C579 51 578.3 51.6 577.7 51.6C577.3 51.6 576.9 51.4 576.5 51C576.2 50.6 576 50.1 576 49.5C576 47.5 577 44.7 579.1 41.1C581.1 37.5 584.1 34.6 588.1 32.4C592.1 30.2 596.3 29.1 600.8 29.1C605.3 29.1 610.5 30.2 616.3 32.4ZM636 32.7C634.2 30.6 632.9 29.3 632.2 28.7C631.8 28.3 630.2 27.1 627.4 25.1L584.7 83.3L637.2 83.3ZM574.3 97.6L565.4 109.7L615 131.1L638 114L637.6 97.6ZM815.6 3.5L820.1 3.5L820.1 21.2L847.2 3.5C860.9 12.2 870.4 19.1 875.7 24.3C880.9 29.5 884.3 34.4 886 39C887.6 43.5 888.5 50.2 888.5 59.1L888.5 121.3L858.4 147.9C850.4 144.7 843.5 142.3 837.6 140.8C831.8 139.3 825.9 138.3 820.1 137.9L820.1 176.1L783.7 176.1L783.7 136.1C773.9 136.7 765.9 138.2 759.5 140.5C753.1 142.9 746.7 146.6 740.3 151.8L737.1 147.9C746 138.2 753.7 131.4 760.2 127.5C766.6 123.6 774.4 120.7 783.7 118.8C783.6 110 782.5 102.9 780.3 97.5C778.1 92.1 774.1 87.3 768.3 82.9C762.5 78.5 755.1 75.1 746.1 72.7L746.1 68.6C750.7 66.3 754.8 63.9 758.4 61.6L783.7 45L783.7 38.1C783.7 31.8 783.1 27.1 781.8 24.1C780.6 21.2 778.3 18.7 774.9 16.8C771.5 14.8 767.8 13.9 763.7 13.9C759.2 13.9 754.2 15.5 748.7 18.8L746.1 15.8C750.7 11.6 755.1 8.5 759.5 6.5C763.9 4.5 768.8 3.5 774.1 3.5C780 3.5 785.4 4.8 790.3 7.3C795.1 9.8 798.6 12.9 800.6 16.6C802.7 20.4 803.8 25.5 803.9 31.8L815.6 23.8ZM820.1 58C825 61.3 829.2 63.6 832.9 64.8C836.5 66.1 840.3 66.7 844.4 66.7C848.5 66.7 852.4 66.1 856.1 64.8C859.8 63.6 864.1 61.3 869 58C869 52.4 868.1 47.8 866.5 44C864.9 40.3 861.4 36.3 856.1 32C850.8 27.7 843 23 832.8 17.9L820.1 26.3ZM815.6 29.3L803.9 37L803.9 171.8L815.6 171.8ZM783.7 50.4L762.4 64.6C766.8 66.5 770.6 68.6 773.7 70.8C776.9 72.9 780.2 75.8 783.7 79.4ZM820.1 93.5C825.3 90.6 829.8 88.6 833.4 87.5C837.1 86.4 840.9 85.8 844.7 85.8C848.6 85.8 852.3 86.4 855.8 87.5C859.4 88.5 863.8 90.5 869 93.5L869 63.1C863.6 66.2 859.1 68.4 855.5 69.5C851.9 70.6 848 71.1 843.8 71.1C839.7 71.1 836 70.6 832.6 69.6C829.2 68.6 825.1 66.7 820.1 63.8ZM820.1 118.8C827.8 119.1 835.4 120.2 842.8 122.2C850.3 124.2 859 127.6 869 132.3L869 99C864.2 95.7 859.9 93.4 856.3 92.2C852.8 91 848.9 90.4 844.7 90.4C840.6 90.4 836.7 91 833.1 92.2C829.4 93.4 825.1 95.7 820.1 99ZM979.2 58.1L979.2 131.2C969.4 135.1 962.3 138.4 958 140.9C954.6 142.8 951.5 145.1 948.4 147.9C938.9 142.2 931.1 138.2 924.9 136C920.2 134.3 914.9 133.4 909 133.1L908 131.2C910.5 129.1 912 127.2 912.7 125.5C913.6 123.3 914.1 119.5 914.1 114.3L914.1 60.6C926 56.7 936.2 51.1 944.7 43.8C953.9 50 965.4 54.7 979.2 58.1ZM933.8 121.7L959.3 132.1L959.3 70.1C951.3 66.4 945.6 63.9 942.3 62.7C939.9 61.9 937.1 61.1 933.8 60.5ZM1048.7 80.1L1071.4 91.9L1071.4 133C1065.9 133.5 1061 134.9 1056.5 137C1052.1 139.2 1047.1 142.8 1041.5 147.9C1036.6 145.1 1032.4 143.1 1028.9 142C1025.3 140.9 1021.6 140.3 1017.6 140.3C1011.5 140.3 1006 142.2 1001.3 145.9C999.5 147.3 998.2 147.9 997.5 147.9C996.7 147.9 996 147.6 995.3 146.9C994.6 146.2 994.2 145.4 994.2 144.7C994.2 143.9 994.9 142.9 996.3 141.6C997.1 140.8 998.4 139.3 1000.3 137.1L1009.2 126.1L1021.7 109.4L1000.4 97.9L1000.4 61.4C1007.1 59.3 1012.4 57 1016.2 54.4C1020 51.9 1023.7 48.3 1027.2 43.8C1035.5 47.4 1042.2 49.8 1047.3 51.3C1051 52.2 1054.4 52.7 1057.8 52.7C1061.4 52.7 1064.3 51.9 1066.3 50.3C1068.3 48.7 1069.3 47.1 1069.3 45.3C1069.3 44.1 1068.7 43 1067.4 41.8C1064.8 39.5 1063.6 37.3 1063.6 35.2C1063.6 33.1 1064.1 31.5 1065.2 30.3C1066.3 29.1 1067.6 28.5 1068.9 28.5C1070.8 28.5 1072.4 29.3 1073.9 31C1075.3 32.7 1076.1 34.9 1076.1 37.6C1076.1 40.4 1075.5 43.1 1074.3 45.8C1073.1 48.5 1070.9 51.9 1067.5 56.2ZM1020.1 86.8L1033.5 93.7L1054.8 65.4C1050.4 66.7 1046.6 67.3 1043.5 67.3C1035.4 67.3 1027.7 64.6 1020.1 59.3ZM1036.9 95.7L1013.4 127.2C1016.2 126.3 1018.9 125.6 1021.4 125.1C1023.9 124.6 1026.1 124.4 1028.1 124.4C1035.6 124.4 1043.4 126.9 1051.5 131.8L1051.5 103.5ZM1085.7 54.5L1113 20.9L1115.8 20.9L1114.8 47.9L1134.5 47.9L1134.5 58.8L1114.8 58.8L1114.8 124.6L1125.8 132.7L1132 127.8L1134.5 130.8L1112.9 147.9C1105.6 140.5 1097.3 135.4 1088.1 132.7L1088.1 130.8C1090.7 129 1092.4 127.2 1093.3 125.3C1094.4 122.9 1094.9 119.4 1094.9 114.8L1094.9 58.8L1085.7 58.8Z';
const mast=`<svg viewBox="-4 -4 1142.5 184.1" role="img" aria-label="RONA Post"><path d="${NEWS_PLATE}"/></svg>`;
const labels={
 edition:T('Новостной выпуск','News edition','新闻版'), market:T('Топливный рынок','Fuel market','燃料市场'),
 region:T('стран СНГ','of the CIS','独联体国家'), search:T('Поиск','Search','搜索'),
 hint:T('Слово или тема','Word or topic','词语或主题'), date:T('Дата','Date','日期'),
 source:T('Источник','Source','来源'), sources:T('Все источники','All sources','所有来源'),
 count:T('Найдено:','Found:','找到：'), refresh:T('Обновить','Refresh','刷新'),
 read:T('Читать','Read','阅读'), front:T('На первую полосу','Front page','返回头版'),
 loading:T('Загрузка выпуска…','Loading edition…','正在加载新闻……'),
 empty:T('Опубликованных материалов пока нет','No published articles yet','暂无已发布文章'),
 none:T('По этому запросу материалов нет','No articles match this search','无匹配文章'),
 error:T('Не удалось загрузить новости','Could not load news','无法加载新闻'),
 denied:T('Нет доступа к новостям. Проверьте сессию.','News access unavailable. Check your session.','无法访问新闻，请检查会话。'),
 open:T('Открыть источник','Open source','打开来源'),
 sourcesTitle:T('Источники','Sources','来源'), commentary:T('Комментарий аналитика','Analyst commentary','分析师评论'),
 previous:T('Предыдущая страница','Previous page','上一页'), next:T('Следующая страница','Next page','下一页'),
 retry:T('Повторить','Try again','重试')
};
const state={rows:[],status:'loading',q:'',date:'',source:'',read:'',page:0,active:false,generation:0,controller:null,last:0};
const pageSize=7, refreshMs=3600000;
const key=(n)=>txt(n.news_id||n.publication_id);
function fromFeed(rows) {
 const out=[],seen=new Set();
 for(const n of rows) {
  // The endpoint is the existing role-gated, verified, distribution-allowed
  // publication projection. Never fall back to external scraping/paid feeds.
  if(!n||typeof n!=='object'||n.verification_status!=='VERIFIED'||restricted(n)||!key(n)||!txt(n.headline))continue;
  const dedup=txt(n.duplicate_group)||key(n);if(seen.has(dedup))continue;seen.add(dedup);out.push(n);
 }
 return out;
}
function filtered(){
 const q=state.q.toLocaleLowerCase();
 return state.rows.filter(n=>(!state.date||day(n)===state.date)&&(!state.source||n.source_name===state.source)&&(!q||[n.headline,n.content_text,n.source_name,n.country_region,n.category,n.product].some(v=>txt(v).toLocaleLowerCase().includes(q))));
}
function category(n){return E(n.category||n.product||'')}
function by(n){return E([n.source_name,day(n)].filter(Boolean).join(', '))}
function excerpt(n,len){const s=txt(n.content_text).replace(/\s+/g,' ');return E(s.length>len?s.slice(0,len).trimEnd()+'…':s)}
function article(n,lead=false){
 const id=E(key(n)), h=lead?'h2':'h3';
 return `<article class="${lead?'lead':''}"><em>${category(n)}</em><${h}><button type="button" data-news-read="${id}">${E(n.headline)}</button></${h}><p class="by">${by(n)}</p><div class="txt${lead&&txt(n.content_text).length>300?' two':''}"><p>${excerpt(n,lead?500:280)}</p></div><button type="button" class="more" data-news-read="${id}">${labels.read}</button></article>`;
}
function link(n){const url=safeUrl(n.source_url);return url?`<a href="${E(url)}" target="_blank" rel="noopener noreferrer">${E(n.source_name||labels.open)}</a>`:E(n.source_name||'')}
function detail(n){
 const refs=Array.isArray(n.source_refs)?n.source_refs.filter(x=>x&&safeUrl(x.source_url)&&!restricted(x)):[];
 return `<header class="run"><button type="button" data-news-read="">${labels.front}</button><b>${mast}</b><span>${E(day(n))}</span></header><div class="full"><em>${category(n)}</em><h2>${E(n.headline)}</h2><p class="by">${by(n)}</p><div class="txt${txt(n.content_text).length>500?' two':''}">${txt(n.content_text).split(/\n+/).filter(Boolean).map(p=>`<p>${E(p)}</p>`).join('')}</div>${txt(n.analyst_commentary)?`<h3>${labels.commentary}</h3><div class="txt">${txt(n.analyst_commentary).split(/\n+/).map(p=>`<p>${E(p)}</p>`).join('')}</div>`:''}<footer><div><strong>${labels.sourcesTitle}</strong><p>${link(n)}</p>${refs.filter(r=>r.source_url!==n.source_url).map(r=>`<p>${link(r)}</p>`).join('')}</div><button type="button" data-news-read="">${labels.front}</button></footer></div>`;
}
function form(){
 const sources=[...new Set(state.rows.map(n=>txt(n.source_name)).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
 return `<div class="desk"><label><span>${labels.search}</span><input type="search" id="newsSearch" value="${E(state.q)}" placeholder="${labels.hint}"></label><label><span>${labels.date}</span><input type="date" id="newsDate" value="${E(state.date)}"></label><label><span>${labels.source}</span><select id="newsSource"><option value="">${labels.sources}</option>${sources.map(v=>`<option value="${E(v)}" ${state.source===v?'selected':''}>${E(v)}</option>`).join('')}</select></label><button type="button" data-news-refresh>${labels.refresh}</button></div>`;
}
function body(){
 const rs=filtered(),pages=Math.max(1,Math.ceil(rs.length/pageSize));state.page=Math.min(state.page,pages-1);
 const slice=rs.slice(state.page*pageSize,(state.page+1)*pageSize);
 let inner='';
 if(state.status!=='ready')inner=`<div class="none" role="status"><h2>${labels[state.status]}</h2>${state.status==='error'?'<button type="button" class="more" data-news-refresh>'+labels.retry+'</button>':''}</div>`;
 else if(!slice.length)inner=`<div class="none"><h2>${state.rows.length?labels.none:labels.empty}</h2></div>`;
 else inner=`<div class="front"><section>${slice.slice(1,3).map(n=>article(n)).join('')}</section><section class="lead">${article(slice[0],true)}</section><section>${slice.slice(3).map(n=>article(n)).join('')}</section></div>${pages>1?`<footer><button type="button" data-news-page="-1" ${state.page===0?'disabled':''}>${labels.previous}</button><span>${state.page+1} / ${pages}</span><button type="button" data-news-page="1" ${state.page===pages-1?'disabled':''}>${labels.next}</button></footer>`:''}`;
 return `<header class="mast"><p>${labels.edition}</p><h1>${mast}</h1><p>${labels.market}<br>${labels.region}</p></header><p class="dateline"><span>${E(day(rs[0]||{}))}</span><span>${labels.count} ${state.status==='ready'?rs.length:'—'}</span></p>${form()}<div data-news-results>${inner}</div>`;
}
function render(){
 if(!state.active)return;
 const focused=D.activeElement, focusId=focused?.id, start=focused?.selectionStart,end=focused?.selectionEnd;
 const n=state.rows.find(n=>key(n)===state.read);
 C.innerHTML=`<div class="press" data-news-live><div class="paper${n?' in-page':''}">${n?detail(n):body()}</div></div>`;
 if(focusId&&D.getElementById(focusId)){const f=D.getElementById(focusId);f.focus();if(start!=null)try{f.setSelectionRange(start,end)}catch{}}
}
function switchPage(id){
 if(!state.active||id===state.read)return;
 const old=C.querySelector('.paper'),press=C.querySelector('.press');
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 state.read=id;
 if(reduced||!old||!press||press.querySelectorAll('.paper').length!==1){render();return;}
 // Use the canonical turn/back keyframes; the original paper remains during
 // the page turn. The newly displayed page is the only interactive page.
 if(id){old.classList.add('turn');old.inert=true;const n=state.rows.find(n=>key(n)===id);press.insertAdjacentHTML('beforeend',`<div class="paper in-page">${detail(n)}</div>`);}
 else {old.classList.add('under');old.inert=true;press.insertAdjacentHTML('beforeend',`<div class="paper back">${body()}</div>`);}
 const newPaper=press.lastElementChild;setTimeout(()=>{if(!state.active||state.read!==id||!press.isConnected)return;old.remove();newPaper.classList.remove('back');},1000);
}
async function loadFeed(){
 if(!state.active)return;state.controller?.abort();const controller=new AbortController();state.controller=controller;
 const generation=++state.generation;state.status='loading';state.rows=[];state.read='';render();
 try{
  const rows=[];let offset=0;
  for(;;){
   const res=await fetch('/portal/news-feed?edition=rona-post&offset='+offset,{credentials:'same-origin',cache:'no-store',headers:{accept:'application/json'},signal:controller.signal});
   if(!state.active||generation!==state.generation)return;
   if(res.status===401||res.status===403){state.status='denied';render();return;}
   if(!res.ok)throw Error('NEWS_FEED_UNAVAILABLE');
   const data=await res.json();
   if(!state.active||generation!==state.generation)return;
   if(data.ok!==true||!Array.isArray(data.news))throw Error('INVALID_FEED');
   if(!data.pagination||data.pagination.offset!==offset||data.pagination.limit!==300)throw Error('INVALID_PAGINATION');
   rows.push(...data.news);
   if(!data.pagination.has_more)break;
   offset+=data.pagination.limit;
   if(offset>1000000)throw Error('INVALID_PAGINATION');
  }
  state.rows=fromFeed(rows);state.status='ready';state.last=Date.now();
  if(state.source&&!state.rows.some(n=>n.source_name===state.source))state.source='';
  render();
 }catch(e){if(!state.active||generation!==state.generation||e.name==='AbortError')return;state.rows=[];state.status='error';render()}
}
function enter(){
 if(D.body.dataset.lens!=='news'){if(state.active){state.active=false;state.generation++;state.controller?.abort();state.rows=[];state.read='';D.body.classList.remove('news-live');}return;}
 if(state.active&&C.querySelector('[data-news-live]'))return;
 state.active=true;D.body.classList.add('news-live');D.body.classList.remove('held');state.page=0;state.read='';loadFeed();
}
new MutationObserver(enter).observe(D.body,{attributes:true,attributeFilter:['data-lens']});
C.addEventListener('click',e=>{
 if(!state.active)return;const b=e.target.closest('[data-news-read],[data-news-page],[data-news-refresh]');if(!b)return;
 if(b.hasAttribute('data-news-refresh')){loadFeed();return}
 if(b.hasAttribute('data-news-page')){state.page+=Number(b.dataset.newsPage);render();return}
 switchPage(b.dataset.newsRead);
});
C.addEventListener('input',e=>{if(state.active&&e.target.id==='newsSearch'){state.q=e.target.value;state.page=0;render()}});
C.addEventListener('change',e=>{if(!state.active)return;if(e.target.id==='newsDate')state.date=e.target.value;else if(e.target.id==='newsSource')state.source=e.target.value;else return;state.page=0;render()});
D.addEventListener('click',e=>{if(state.active&&state.read&&e.target.closest('#back')){e.preventDefault();e.stopImmediatePropagation();switchPage('')}},true);
D.addEventListener('keydown',e=>{if(state.active&&state.read&&e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();switchPage('')}},true);
setInterval(()=>{if(state.active&&!D.hidden&&!state.read&&Date.now()-state.last>=refreshMs)loadFeed()},refreshMs);
D.addEventListener('visibilitychange',()=>{if(state.active&&!D.hidden&&!state.read&&Date.now()-state.last>=refreshMs)loadFeed()});
enter();
})();
