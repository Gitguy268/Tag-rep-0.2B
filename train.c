// Fit field-conditional character n-gram log frequencies, then pack two weights per byte.
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#define FULL (1u<<26)
#define SMALL (1u<<17)
static uint32_t full[3][FULL], small[3][SMALL];

static void learn(unsigned field, const unsigned char *s) {
    uint32_t hist[9] = {0};
    for (unsigned i=1; ; i++) {
        unsigned c = *s++;
        if (c>=128) {
            unsigned n = c>=240 ? 3 : c>=224 ? 2 : 1;
            c &= 63u>>n;
            while (n--) c = c*64 + (*s++ & 63);
        }
        hist[i%9] = c;
        unsigned uni = c & 65535;
        ++full[field][uni];
        ++small[field][uni];
        uint32_t h = (2166136261u ^ c) * 16777619u;
        for (unsigned j=1; j<=i && j<9; j++) {
            h = (h ^ hist[(i-j)%9]) * 16777619u;
            uint32_t mix = h ^ (h>>16);
            ++full[field][65536 + mix % (FULL-65536)];
            if (j==1) ++small[field][65536 + (mix & 65535)];
        }
        if (!c) break;
    }
}

static int quant(uint32_t count) {
    int bits = count ? 32-__builtin_clz(count) : 0;
    return bits>15 ? 15 : bits;
}

static void pack(const char *file, uint32_t *p, size_t n) {
    FILE *f = fopen(file,"wb");
    if (!f) exit(1);
    size_t used=0;
    for (size_t i=0; i<n; i+=2) {
        used += (p[i]!=0)+(p[i+1]!=0);
        if (putc(quant(p[i]) | (quant(p[i+1])<<4),f)==EOF) exit(1);
    }
    if (fclose(f)) exit(1);
    printf("%s: %zu / %zu nonzero\n",file,used,n);
}

int main(void) {
    char row[4096];
    unsigned rows = 0;
    while (fgets(row,sizeof row,stdin)) {
        char *p=row;
        for (int k=0;k<3;k++) {
            char *end=strchr(p, k==2?'\n':'\t');
            if (!end) return 1;
            *end=0;
            learn(k,(unsigned char *)p);
            p=end+1;
        }
        if (++rows%1000000==0) fprintf(stderr,"%u rows\n",rows);
    }
    if (rows!=6000000 || ferror(stdin)) return 1;
    pack("tag-rep.tr4",full[0],3*FULL);
    pack("../data/compact.tr4",small[0],3*SMALL);
}
