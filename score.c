// Each row holds field, length, start sentinel, Unicode scalars and end sentinel.
typedef unsigned U;
static U weight(const unsigned char *p, U i) {
    return (p[i/2]>>((i&1)*4)) & 15;
}

float score(const unsigned char *weights, U width, const U *row) {
    const unsigned char *p = weights + row[0]*(width/2);
    U n = row[1], sum = 0;
    const U *s = row+2;
    for (U i=1;i<=n+1;i++) {
        U c=s[i], h=(2166136261u^c)*16777619u;
        if (i<=n) sum += 4*weight(p,c&65535);
        for (U j=1;j<=i && j<(width==131072?2:9);j++) {
            h=(h^s[i-j])*16777619u;
            sum += weight(p,65536+(h^(h>>16))%(width-65536));
        }
    }
    return (float)sum/n;
}
