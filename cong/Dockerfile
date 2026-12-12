FROM node:24-alpine
WORKDIR /cong
COPY package.json ./
COPY src ./src
RUN mkdir -p /du-lieu && chown node:node /du-lieu
USER node
ENV KHO=/du-lieu/cong.db DIA_CHI=0.0.0.0 CONG=8885 NODE_NO_WARNINGS=1
EXPOSE 8885
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:8885/suc-khoe || exit 1
CMD ["node", "src/may-chu.mjs"]
